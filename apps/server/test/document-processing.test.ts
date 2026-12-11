import assert from "node:assert/strict";
import test from "node:test";
import type { SupabaseClient } from "@supabase/supabase-js";
import { env } from "../src/config/env";
import { listUserDocumentChunks, processUserDocument } from "../src/services/documentProcessing.service";
import { deleteUserDocument } from "../src/services/documents.service";
import { AppError } from "../src/utils/AppError";
import type { DocumentRow } from "../src/services/documents.service";
import { createPdfFixture } from "./helpers/pdf-fixture";

interface FakeChunk extends Record<string, unknown> {
  id: string;
  document_id: string;
  user_id: string;
  generation_id: string;
  chunk_index: number;
  content: string;
  page_start: number;
  page_end: number;
  metadata: Record<string, never>;
  embedding: string | null;
  embedding_model: string | null;
  embedded_at: string | null;
  created_at: string;
}

const mockEmbedChunks = async (texts: string[]): Promise<number[][]> =>
  texts.map((_, idx) => {
    const vec = Array.from({ length: 768 }, (__, dim) =>
      dim === idx % 768 ? 1 : 0
    );
    return vec;
  });

interface FakeDocument extends DocumentRow {
  user_id: string;
}

class FakeSupabase {
  readonly documents: FakeDocument[];
  readonly chunks: FakeChunk[] = [];
  source: Buffer;
  downloads = 0;
  failInsertAtBatch: number | null = null;
  insertBatches = 0;
  storageRemoved = false;
  downloadGate: Promise<void> | null = null;
  releaseDownload: (() => void) | null = null;

  constructor(source: Buffer, ownerId = "owner-1", documentId = "document-1") {
    this.source = source;
    this.documents = [
      {
        id: documentId,
        user_id: ownerId,
        filename: "fixture.pdf",
        mime_type: "application/pdf",
        file_size: source.byteLength,
        status: "uploaded",
        processing_error: null,
        processing_started_at: null,
        pages_count: null,
        chunks_count: 0,
        embeddings_count: 0,
        embedding_model: null,
        pages_without_text: [],
        active_chunk_generation_id: null,
        storage_path: `${ownerId}/${documentId}.pdf`,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
    ];
  }

  asClient(): SupabaseClient {
    return this as unknown as SupabaseClient;
  }

  from(table: string): FakeQuery {
    return new FakeQuery(this, table);
  }

  storage = {
    from: (_bucket: string) => ({
      download: async (_path: string) => {
        this.downloads += 1;
        if (this.downloadGate) {
          await this.downloadGate;
        }
        return { data: new Blob([this.source]), error: null };
      },
      remove: async (_paths: string[]) => {
        this.storageRemoved = true;
        return { error: null };
      },
    }),
  };
}

class FakeQuery {
  private operation: "select" | "update" | "delete" = "select";
  private values: Record<string, unknown> = {};
  private readonly equals = new Map<string, unknown>();
  private readonly notEquals = new Map<string, unknown>();
  private readonly isNullChecks = new Map<string, unknown>();
  private claimCondition: string | null = null;
  private rangeStart = 0;
  private rangeEnd = Number.MAX_SAFE_INTEGER;
  private orderColumn: string | null = null;

  constructor(
    private readonly client: FakeSupabase,
    private readonly table: string
  ) {}

  select(_columns?: string, _options?: Record<string, unknown>): this {
    return this;
  }

  update(values: Record<string, unknown>): this {
    this.operation = "update";
    this.values = values;
    return this;
  }

  delete(): this {
    this.operation = "delete";
    return this;
  }

  eq(column: string, value: unknown): this {
    this.equals.set(column, value);
    return this;
  }

  neq(column: string, value: unknown): this {
    this.notEquals.set(column, value);
    return this;
  }

  is(column: string, value: unknown): this {
    this.isNullChecks.set(column, value);
    return this;
  }

  or(condition: string): this {
    this.claimCondition = condition;
    return this;
  }

  order(column: string): this {
    this.orderColumn = column;
    return this;
  }

  range(start: number, end: number): this {
    this.rangeStart = start;
    this.rangeEnd = end;
    return this;
  }

  async maybeSingle<T>(): Promise<{ data: T | null; error: null }> {
    const result = this.execute();
    return { data: (result.data[0] as T | undefined) ?? null, error: null };
  }

  async insert(values: Record<string, unknown>[]): Promise<{ error: Error | null }> {
    this.client.insertBatches += 1;
    if (this.client.failInsertAtBatch === this.client.insertBatches) {
      return { error: new Error("simulated insert failure") };
    }

    for (const value of values) {
      this.client.chunks.push({
        embedding: null,
        embedding_model: null,
        embedded_at: null,
        ...value,
        id: `chunk-${this.client.chunks.length + 1}`,
        created_at: new Date().toISOString(),
      } as FakeChunk);
    }
    return { error: null };
  }

  then<TResult1 = { data: unknown[]; error: null; count: number | null }, TResult2 = never>(
    onfulfilled?:
      | ((value: { data: unknown[]; error: null; count: number | null }) => TResult1 | PromiseLike<TResult1>)
      | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null
  ): Promise<TResult1 | TResult2> {
    return Promise.resolve(this.execute()).then(onfulfilled, onrejected);
  }

  private get rows(): Array<Record<string, unknown>> {
    if (this.table === "documents") {
      return this.client.documents as Array<Record<string, unknown>>;
    }
    return this.client.chunks;
  }

  private matches(row: Record<string, unknown>): boolean {
    for (const [column, value] of this.equals) {
      if (row[column] !== value) {
        return false;
      }
    }
    for (const [column, value] of this.notEquals) {
      if (row[column] === value) {
        return false;
      }
    }
    for (const [column, value] of this.isNullChecks) {
      if ((row[column] ?? null) !== value) {
        return false;
      }
    }
    if (
      this.claimCondition &&
      (row.status === "processing" ||
        row.status === "extracting" ||
        row.status === "embedding")
    ) {
      const cutoff = this.claimCondition.split("processing_started_at.lt.")[1];
      const startedAt = row.processing_started_at;
      if (
        typeof cutoff !== "string" ||
        typeof startedAt !== "string" ||
        Date.parse(startedAt) >= Date.parse(cutoff)
      ) {
        return false;
      }
    }
    return true;
  }

  private execute(): {
    data: unknown[];
    error: null;
    count: number | null;
  } {
    let rows = this.rows.filter((row) => this.matches(row));

    if (this.operation === "update") {
      for (const row of rows) {
        Object.assign(row, this.values, { updated_at: new Date().toISOString() });
      }
    } else if (this.operation === "delete") {
      const set = new Set(rows);
      if (this.table === "documents") {
        const documentIds = new Set(rows.map((row) => row.id));
        for (let index = this.client.chunks.length - 1; index >= 0; index -= 1) {
          if (documentIds.has(this.client.chunks[index].document_id)) {
            this.client.chunks.splice(index, 1);
          }
        }
      }
      if (this.table === "documents") {
        for (let index = this.client.documents.length - 1; index >= 0; index -= 1) {
          if (set.has(this.client.documents[index])) {
            this.client.documents.splice(index, 1);
          }
        }
      } else {
        for (let index = this.client.chunks.length - 1; index >= 0; index -= 1) {
          if (set.has(this.client.chunks[index])) {
            this.client.chunks.splice(index, 1);
          }
        }
      }
    }

    if (this.orderColumn) {
      rows = rows.sort((left, right) =>
        String(left[this.orderColumn!] ?? "").localeCompare(
          String(right[this.orderColumn!] ?? "")
        )
      );
    }
    const count = rows.length;
    return {
      data: rows.slice(this.rangeStart, this.rangeEnd + 1),
      error: null,
      count,
    };
  }
}

function fixture(text: string): Buffer {
  return createPdfFixture([[{ text, x: 50, y: 740 }]]);
}

test("processing publishes chunks only after complete extraction and replaces old generations", async () => {
  const fake = new FakeSupabase(fixture("Original document text."));
  const client = fake.asClient();
  const first = await processUserDocument("owner-1", "document-1", client, {
    embedChunks: mockEmbedChunks,
  });
  const firstGeneration = fake.documents[0].active_chunk_generation_id;
  assert.equal(first.status, "ready", first.processingError ?? "no processingError");
  assert.equal(first.chunksCount, 1);
  assert.equal(first.embeddingsCount, 1);
  assert.equal(fake.chunks.length, 1);
  assert.ok(fake.chunks[0].embedding);

  fake.source = fixture("Replacement text is the only active document content.");
  const second = await processUserDocument("owner-1", "document-1", client, {
    embedChunks: mockEmbedChunks,
  });
  assert.equal(second.status, "ready");
  assert.equal(second.embeddingsCount, 1);
  assert.notEqual(fake.documents[0].active_chunk_generation_id, firstGeneration);
  assert.equal(fake.chunks.length, 1);
  assert.equal(fake.chunks[0].generation_id, fake.documents[0].active_chunk_generation_id);
  assert.match(fake.chunks[0].content, /Replacement text/);
  assert.doesNotMatch(fake.chunks[0].content, /Original document text/);
  const listed = await listUserDocumentChunks(
    "owner-1",
    "document-1",
    20,
    0,
    client
  );
  assert.equal(listed.total, 1);
  assert.match(listed.chunks[0].content, /Replacement text/);
});

test("rejects concurrent processing of the same document", async () => {
  const fake = new FakeSupabase(fixture("Concurrent processing."));
  let release!: () => void;
  fake.downloadGate = new Promise<void>((resolve) => {
    release = resolve;
  });

  const firstRequest = processUserDocument(
    "owner-1",
    "document-1",
    fake.asClient(),
    { embedChunks: mockEmbedChunks }
  );
  for (let attempt = 0; attempt < 50 && fake.downloads === 0; attempt += 1) {
    await new Promise((resolve) => setImmediate(resolve));
  }
  assert.equal(fake.downloads, 1);

  await assert.rejects(
    processUserDocument("owner-1", "document-1", fake.asClient(), {
      embedChunks: mockEmbedChunks,
    }),
    (error: unknown) =>
      error instanceof AppError &&
      error.statusCode === 409 &&
      error.code === "DOCUMENT_PROCESSING_IN_PROGRESS"
  );
  release();
  assert.equal((await firstRequest).status, "ready");
});

test("reclaims stale processing and discards its unpublished chunks", async () => {
  const fake = new FakeSupabase(fixture("Recovered document."));
  fake.documents[0].status = "processing";
  fake.documents[0].processing_started_at = new Date(
    Date.now() - 31 * 60 * 1000
  ).toISOString();
  fake.documents[0].active_chunk_generation_id = "old-generation";
  fake.chunks.push({
    id: "stale-chunk",
    document_id: "document-1",
    user_id: "owner-1",
    generation_id: "old-generation",
    chunk_index: 0,
    content: "Unpublished stale text.",
    page_start: 1,
    page_end: 1,
    metadata: {},
    embedding: "[0.1,0.2]",
    embedding_model: "gemini-embedding-001",
    embedded_at: new Date().toISOString(),
    created_at: new Date().toISOString(),
  });

  const result = await processUserDocument(
    "owner-1",
    "document-1",
    fake.asClient(),
    { embedChunks: mockEmbedChunks }
  );
  assert.equal(result.status, "ready");
  assert.equal(fake.chunks.length, 1);
  assert.equal(fake.chunks[0].content.includes("Recovered document"), true);
  assert.notEqual(fake.chunks[0].generation_id, "old-generation");
});

test("reports scanned PDFs and cleans up partially saved chunks after a failure", async () => {
  const mixed = new FakeSupabase(
    createPdfFixture([
      [{ text: "Selectable text.", x: 50, y: 740 }],
      [],
    ])
  );
  const mixedResult = await processUserDocument(
    "owner-1",
    "document-1",
    mixed.asClient(),
    { embedChunks: mockEmbedChunks }
  );
  assert.equal(mixedResult.status, "ready");
  assert.deepEqual(mixedResult.pagesWithoutText, [2]);

  const scanned = new FakeSupabase(createPdfFixture([[]]));
  const scannedResult = await processUserDocument(
    "owner-1",
    "document-1",
    scanned.asClient()
  );
  assert.equal(scannedResult.status, "failed");
  assert.match(scannedResult.processingError ?? "", /scanned or image-only/);
  assert.equal(scanned.chunks.length, 0);

  const longPdf = createPdfFixture(
    Array.from({ length: 16 }, () =>
      Array.from({ length: 100 }, (_, index) => ({
        text: "long-content",
        x: 50,
        y: 740 - index * 15,
      }))
    )
  );
  const partial = new FakeSupabase(longPdf);
  partial.failInsertAtBatch = 2;
  const previousChunkSize = env.documentChunkSize;
  const previousOverlap = env.documentChunkOverlap;
  env.documentChunkSize = 200;
  env.documentChunkOverlap = 20;
  let failedResult: Awaited<ReturnType<typeof processUserDocument>>;
  try {
    failedResult = await processUserDocument(
      "owner-1",
      "document-1",
      partial.asClient()
    );
  } finally {
    env.documentChunkSize = previousChunkSize;
    env.documentChunkOverlap = previousOverlap;
  }
  assert.ok(
    partial.insertBatches >= 2,
    `inserted ${partial.insertBatches} batches; status=${failedResult.status}, chunks=${failedResult.chunksCount}`
  );
  assert.equal(failedResult.status, "failed");
  assert.equal(failedResult.chunksCount, 0);
  assert.equal(partial.chunks.length, 0);
});

test("does not allow another user to process or read document chunks", async () => {
  const fake = new FakeSupabase(fixture("Private document text."));
  const client = fake.asClient();

  await assert.rejects(
    processUserDocument("another-user", "document-1", client),
    (error: unknown) =>
      error instanceof AppError &&
      error.statusCode === 404 &&
      error.code === "DOCUMENT_NOT_FOUND"
  );
  await assert.rejects(
    listUserDocumentChunks("another-user", "document-1", 10, 0, client),
    (error: unknown) =>
      error instanceof AppError &&
      error.statusCode === 404 &&
      error.code === "DOCUMENT_NOT_FOUND"
  );
  assert.equal(fake.downloads, 0);
});

test("document deletion removes storage and cascades its chunks and embeddings", async () => {
  const fake = new FakeSupabase(fixture("Delete me."));
  const client = fake.asClient();
  const processed = await processUserDocument("owner-1", "document-1", client, {
    embedChunks: mockEmbedChunks,
  });
  assert.equal(processed.status, "ready");
  assert.equal(fake.chunks.length, 1);
  assert.ok(fake.chunks[0].embedding);

  await deleteUserDocument("owner-1", "document-1", client);
  assert.equal(fake.storageRemoved, true);
  assert.equal(fake.documents.length, 0);
  assert.equal(fake.chunks.length, 0);
});

test("embedding failure cleans up chunks and never marks document as ready", async () => {
  const fake = new FakeSupabase(fixture("Will fail during embedding."));
  const failed = await processUserDocument("owner-1", "document-1", fake.asClient(), {
    embedChunks: async () => {
      throw new AppError("Gemini embedding rate limit reached.", 429, "GEMINI_RATE_LIMITED");
    },
  });

  assert.equal(failed.status, "failed");
  assert.equal(failed.chunksCount, 0);
  assert.equal(failed.embeddingsCount, 0);
  assert.equal(fake.chunks.length, 0);
  assert.match(failed.processingError ?? "", /rate limit/i);
});

test("incomplete embedding count fails cleanly without marking ready", async () => {
  const fake = new FakeSupabase(fixture("Incomplete embedding response."));
  const failed = await processUserDocument("owner-1", "document-1", fake.asClient(), {
    embedChunks: async () => [],
  });

  assert.equal(failed.status, "failed");
  assert.equal(failed.embeddingsCount, 0);
  assert.equal(fake.chunks.length, 0);
});

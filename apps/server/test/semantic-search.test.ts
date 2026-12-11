import assert from "node:assert/strict";
import test from "node:test";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Request, Response } from "express";
import { semanticSearchController } from "../src/controllers/search.controller";
import { searchUserDocuments } from "../src/services/semanticSearch.service";
import { AppError } from "../src/utils/AppError";

interface MockDoc {
  id: string;
  user_id: string;
}

interface MockRpcRow {
  chunk_id: string;
  document_id: string;
  filename: string;
  chunk_index: number;
  content: string;
  page_start: number;
  page_end: number;
  similarity: number;
}

function createFakeSearchSupabase(options: {
  documents?: MockDoc[];
  rpcRows?: MockRpcRow[];
  rpcError?: Error | null;
}) {
  const rpcCalls: Array<{ fn: string; args: Record<string, unknown> }> = [];

  const client = {
    from: (table: string) => {
      assert.equal(table, "documents");
      const filters = new Map<string, unknown>();
      const query = {
        select: () => query,
        eq: (col: string, val: unknown) => {
          filters.set(col, val);
          return query;
        },
        maybeSingle: async () => {
          const match = (options.documents ?? []).find(
            (doc) =>
              doc.id === filters.get("id") &&
              doc.user_id === filters.get("user_id")
          );
          return { data: match ?? null, error: null };
        },
      };
      return query;
    },
    rpc: async (fn: string, args: Record<string, unknown>) => {
      rpcCalls.push({ fn, args });
      if (options.rpcError) {
        return { data: null, error: options.rpcError };
      }
      return { data: options.rpcRows ?? [], error: null };
    },
  };

  return {
    client: client as unknown as SupabaseClient,
    rpcCalls,
  };
}

const mockEmbedQuery = async (): Promise<number[]> =>
  Array.from({ length: 768 }, (_, i) => (i === 0 ? 1 : 0));

test("returns ranked semantic search results with document and page metadata", async () => {
  const { client, rpcCalls } = createFakeSearchSupabase({
    rpcRows: [
      {
        chunk_id: "chunk-1",
        document_id: "11111111-1111-4111-8111-111111111111",
        filename: "report.pdf",
        chunk_index: 2,
        content: "Revenue grew 24% year over year.",
        page_start: 3,
        page_end: 4,
        similarity: 0.91,
      },
    ],
  });

  const response = await searchUserDocuments(
    {
      userId: "user-1",
      query: "What was the revenue growth?",
      limit: 5,
    },
    { supabase: client, embedQuery: mockEmbedQuery }
  );

  assert.equal(response.total, 1);
  assert.equal(response.results[0].filename, "report.pdf");
  assert.equal(response.results[0].pageStart, 3);
  assert.equal(response.results[0].pageEnd, 4);
  assert.equal(response.results[0].similarity, 0.91);
  assert.equal(rpcCalls[0].fn, "match_document_chunks");
  assert.equal(rpcCalls[0].args.p_user_id, "user-1");
  assert.equal(rpcCalls[0].args.p_match_count, 5);
  assert.equal(rpcCalls[0].args.p_document_id, null);
});

test("filters semantic search to a specific owned document", async () => {
  const docId = "11111111-1111-4111-8111-111111111111";
  const { client, rpcCalls } = createFakeSearchSupabase({
    documents: [{ id: docId, user_id: "user-1" }],
    rpcRows: [],
  });

  const result = await searchUserDocuments(
    {
      userId: "user-1",
      query: "Find section 2",
      documentId: docId,
      limit: 3,
    },
    { supabase: client, embedQuery: mockEmbedQuery }
  );

  assert.equal(result.total, 0);
  assert.deepEqual(result.results, []);
  assert.equal(rpcCalls[0].args.p_document_id, docId);
});

test("prevents cross-user document access in semantic search", async () => {
  const otherUsersDocId = "22222222-2222-4222-8222-222222222222";
  let embedCalled = false;
  const { client, rpcCalls } = createFakeSearchSupabase({
    documents: [{ id: otherUsersDocId, user_id: "user-2" }],
  });

  await assert.rejects(
    searchUserDocuments(
      {
        userId: "user-1",
        query: "secret findings",
        documentId: otherUsersDocId,
      },
      {
        supabase: client,
        embedQuery: async () => {
          embedCalled = true;
          return mockEmbedQuery();
        },
      }
    ),
    (error: unknown) =>
      error instanceof AppError &&
      error.statusCode === 404 &&
      error.code === "DOCUMENT_NOT_FOUND"
  );

  assert.equal(embedCalled, false);
  assert.equal(rpcCalls.length, 0);
});

test("hides internal database errors from semantic search clients", async () => {
  const { client } = createFakeSearchSupabase({
    rpcError: new Error("relation document_chunks permission denied"),
  });

  await assert.rejects(
    searchUserDocuments(
      { userId: "user-1", query: "test query" },
      { supabase: client, embedQuery: mockEmbedQuery }
    ),
    (error: unknown) =>
      error instanceof AppError &&
      error.statusCode === 500 &&
      error.code === "SEMANTIC_SEARCH_FAILED" &&
      !error.message.includes("relation")
  );
});

test("validates invalid semantic search requests in controller", async () => {
  const runController = async (
    body: unknown,
    user: { id: string; email: string } | null = {
      id: "user-1",
      email: "user@example.com",
    }
  ): Promise<unknown> => {
    let capturedError: unknown = null;
    const req = { body, user: user ?? undefined } as unknown as Request;
    const res = {
      status: () => res,
      json: () => res,
    } as unknown as Response;
    await semanticSearchController(req, res, (err?: unknown) => {
      capturedError = err ?? null;
    });
    return capturedError;
  };

  const unauthErr = await runController({ query: "hello" }, null);
  assert.ok(unauthErr instanceof AppError && unauthErr.statusCode === 401);

  const emptyErr = await runController({ query: "   " });
  assert.ok(emptyErr instanceof AppError && emptyErr.statusCode === 400);

  const badUuidErr = await runController({
    query: "hello",
    documentId: "not-a-uuid",
  });
  assert.ok(badUuidErr instanceof AppError && badUuidErr.statusCode === 400);

  const badLimitErr = await runController({
    query: "hello",
    limit: 100,
  });
  assert.ok(badLimitErr instanceof AppError && badLimitErr.statusCode === 400);
});

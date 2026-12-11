import assert from "node:assert/strict";
import test from "node:test";
import {
  embedDocumentChunks,
  embedSearchQuery,
  type EmbedContentClient,
} from "../src/services/geminiEmbeddings.service";
import { AppError } from "../src/utils/AppError";

function makeVector(dimensions: number, fill = 1): number[] {
  return Array.from({ length: dimensions }, (_, idx) => (idx === 0 ? fill : 0.5));
}

test("generates 768-dimensional L2-normalized embeddings for chunks and queries", async () => {
  const calls: Array<{
    model: string;
    contents: string | string[];
    taskType?: string;
    outputDimensionality?: number;
  }> = [];

  const mockClient: EmbedContentClient = {
    models: {
      embedContent: async (params) => {
        calls.push({
          model: params.model,
          contents: params.contents,
          taskType: params.config?.taskType,
          outputDimensionality: params.config?.outputDimensionality,
        });
        const count = Array.isArray(params.contents) ? params.contents.length : 1;
        return {
          embeddings: Array.from({ length: count }, () => ({
            values: makeVector(768, 2),
          })),
        };
      },
    },
  };

  const chunkVectors = await embedDocumentChunks(["First chunk", "Second chunk"], {
    client: mockClient,
    model: "gemini-embedding-001",
    dimensions: 768,
    batchSize: 10,
  });

  assert.equal(chunkVectors.length, 2);
  assert.equal(chunkVectors[0].length, 768);
  const norm = Math.sqrt(chunkVectors[0].reduce((sum, v) => sum + v * v, 0));
  assert.ok(Math.abs(norm - 1) < 1e-6, `expected unit norm, got ${norm}`);
  assert.equal(calls[0].taskType, "RETRIEVAL_DOCUMENT");
  assert.equal(calls[0].outputDimensionality, 768);

  const queryVector = await embedSearchQuery("What are the main findings?", {
    client: mockClient,
    model: "gemini-embedding-001",
    dimensions: 768,
  });

  assert.equal(queryVector.length, 768);
  assert.equal(calls[1].taskType, "RETRIEVAL_QUERY");
});

test("processes chunks in configured batches", async () => {
  const batchSizes: number[] = [];

  const mockClient: EmbedContentClient = {
    models: {
      embedContent: async (params) => {
        const count = Array.isArray(params.contents) ? params.contents.length : 1;
        batchSizes.push(count);
        return {
          embeddings: Array.from({ length: count }, () => ({
            values: makeVector(768, 1),
          })),
        };
      },
    },
  };

  const inputs = ["c1", "c2", "c3", "c4", "c5"];
  const vectors = await embedDocumentChunks(inputs, {
    client: mockClient,
    batchSize: 2,
    dimensions: 768,
  });

  assert.equal(vectors.length, 5);
  assert.deepEqual(batchSizes, [2, 2, 1]);
});

test("retries transient 429 rate limits and 503 errors with exponential backoff", async () => {
  let attempts = 0;
  const delays: number[] = [];

  const mockClient: EmbedContentClient = {
    models: {
      embedContent: async () => {
        attempts += 1;
        if (attempts === 1) {
          throw Object.assign(new Error("429 RESOURCE_EXHAUSTED"), { status: 429 });
        }
        if (attempts === 2) {
          throw Object.assign(new Error("503 Service Unavailable"), { status: 503 });
        }
        return {
          embeddings: [{ values: makeVector(768, 1) }],
        };
      },
    },
  };

  const vector = await embedSearchQuery("retry query", {
    client: mockClient,
    dimensions: 768,
    maxRetries: 3,
    baseDelayMs: 10,
    sleep: async (ms) => {
      delays.push(ms);
    },
  });

  assert.equal(attempts, 3);
  assert.equal(delays.length, 2);
  assert.ok(delays[1] >= delays[0]);
  assert.equal(vector.length, 768);
});

test("throws GEMINI_RATE_LIMITED when 429 persists past maxRetries", async () => {
  let attempts = 0;
  const mockClient: EmbedContentClient = {
    models: {
      embedContent: async () => {
        attempts += 1;
        throw Object.assign(new Error("429 Rate Limit"), { status: 429 });
      },
    },
  };

  await assert.rejects(
    embedSearchQuery("rate limited", {
      client: mockClient,
      dimensions: 768,
      maxRetries: 2,
      baseDelayMs: 1,
      sleep: async () => {},
    }),
    (error: unknown) =>
      error instanceof AppError &&
      error.statusCode === 429 &&
      error.code === "GEMINI_RATE_LIMITED"
  );
  assert.equal(attempts, 3);
});

test("does not retry permanent 400/401 errors and rejects dimension mismatches", async () => {
  let permanentAttempts = 0;
  const authFailClient: EmbedContentClient = {
    models: {
      embedContent: async () => {
        permanentAttempts += 1;
        throw Object.assign(new Error("401 Unauthorized"), { status: 401 });
      },
    },
  };

  await assert.rejects(
    embedSearchQuery("bad key", {
      client: authFailClient,
      dimensions: 768,
      maxRetries: 3,
      baseDelayMs: 1,
      sleep: async () => {},
    }),
    (error: unknown) =>
      error instanceof AppError &&
      error.statusCode === 502 &&
      error.code === "GEMINI_EMBEDDING_FAILED"
  );
  assert.equal(permanentAttempts, 1);

  const badDimClient: EmbedContentClient = {
    models: {
      embedContent: async () => ({
        embeddings: [{ values: [0.1, 0.2, 0.3] }],
      }),
    },
  };

  await assert.rejects(
    embedSearchQuery("wrong dimensions", {
      client: badDimClient,
      dimensions: 768,
    }),
    (error: unknown) =>
      error instanceof AppError &&
      error.code === "GEMINI_INVALID_EMBEDDING_DIMENSION"
  );
});

test("fails cleanly when GEMINI_API_KEY is missing", async () => {
  await assert.rejects(
    embedSearchQuery("hello", { apiKey: "" }),
    (error: unknown) =>
      error instanceof AppError &&
      error.statusCode === 503 &&
      error.code === "GEMINI_NOT_CONFIGURED"
  );
});

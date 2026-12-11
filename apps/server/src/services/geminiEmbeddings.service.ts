import { GoogleGenAI } from "@google/genai";
import { env } from "../config/env";
import { AppError } from "../utils/AppError";

export type EmbeddingTaskType = "RETRIEVAL_DOCUMENT" | "RETRIEVAL_QUERY";

export interface EmbedContentClient {
  models: {
    embedContent(params: {
      model: string;
      contents: string | string[];
      config?: {
        taskType?: EmbeddingTaskType | string;
        outputDimensionality?: number;
      };
    }): Promise<{
      embeddings?: Array<{
        values?: number[];
      }>;
    }>;
  };
}

export interface GeminiEmbeddingOptions {
  client?: EmbedContentClient;
  apiKey?: string;
  model?: string;
  dimensions?: number;
  batchSize?: number;
  maxRetries?: number;
  baseDelayMs?: number;
  sleep?: (ms: number) => Promise<void>;
}

const DEFAULT_MAX_RETRIES = 3;
const DEFAULT_BASE_DELAY_MS = 500;

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function normalizeVector(values: number[]): number[] {
  let sumOfSquares = 0;
  for (const value of values) {
    if (!Number.isFinite(value)) {
      throw new AppError(
        "Received non-finite value in embedding vector.",
        502,
        "GEMINI_INVALID_EMBEDDING"
      );
    }
    sumOfSquares += value * value;
  }

  const norm = Math.sqrt(sumOfSquares);
  if (norm === 0) {
    throw new AppError(
      "Received zero-norm embedding vector.",
      502,
      "GEMINI_INVALID_EMBEDDING"
    );
  }

  return values.map((value) => value / norm);
}

export function formatPgVector(values: number[]): string {
  return `[${values.join(",")}]`;
}

function getHttpStatus(error: unknown): number | undefined {
  if (typeof error !== "object" || error === null) {
    return undefined;
  }
  const candidate = error as { status?: unknown; statusCode?: unknown; code?: unknown };
  if (typeof candidate.status === "number") {
    return candidate.status;
  }
  if (typeof candidate.statusCode === "number") {
    return candidate.statusCode;
  }
  if (typeof candidate.code === "number") {
    return candidate.code;
  }
  return undefined;
}

function isRateLimitError(error: unknown): boolean {
  const status = getHttpStatus(error);
  if (status === 429) {
    return true;
  }
  const message = error instanceof Error ? error.message.toUpperCase() : "";
  return (
    message.includes("429") ||
    message.includes("RESOURCE_EXHAUSTED") ||
    message.includes("RATE LIMIT")
  );
}

function isTransientError(error: unknown): boolean {
  if (error instanceof AppError) {
    return false;
  }
  if (isRateLimitError(error)) {
    return true;
  }

  const status = getHttpStatus(error);
  if (status !== undefined) {
    return status === 408 || status === 500 || status === 502 || status === 503 || status === 504;
  }

  const message = error instanceof Error ? error.message.toUpperCase() : "";
  return (
    message.includes("UNAVAILABLE") ||
    message.includes("ETIMEDOUT") ||
    message.includes("ECONNRESET") ||
    message.includes("FETCH FAILED") ||
    message.includes("NETWORK") ||
    message.includes("TIMEOUT")
  );
}

function createClient(apiKey: string): EmbedContentClient {
  if (!apiKey) {
    throw new AppError(
      "Gemini API key is not configured on the server.",
      503,
      "GEMINI_NOT_CONFIGURED"
    );
  }
  return new GoogleGenAI({ apiKey });
}

async function embedBatchWithRetry(
  client: EmbedContentClient,
  texts: string[],
  taskType: EmbeddingTaskType,
  model: string,
  dimensions: number,
  maxRetries: number,
  baseDelayMs: number,
  sleep: (ms: number) => Promise<void>
): Promise<number[][]> {
  let attempt = 0;

  while (true) {
    try {
      const response = await client.models.embedContent({
        model,
        contents: texts.length === 1 ? texts[0] : texts,
        config: {
          taskType,
          outputDimensionality: dimensions,
        },
      });

      const rawEmbeddings = response.embeddings ?? [];
      if (rawEmbeddings.length !== texts.length) {
        throw new AppError(
          `Expected ${texts.length} embeddings from Gemini, received ${rawEmbeddings.length}.`,
          502,
          "GEMINI_INVALID_EMBEDDING"
        );
      }

      return rawEmbeddings.map((item) => {
        const values = item.values;
        if (!Array.isArray(values) || values.length !== dimensions) {
          throw new AppError(
            `Expected ${dimensions}-dimensional embedding, received ${Array.isArray(values) ? values.length : 0}.`,
            502,
            "GEMINI_INVALID_EMBEDDING_DIMENSION"
          );
        }
        return normalizeVector(values);
      });
    } catch (error) {
      if (attempt < maxRetries && isTransientError(error)) {
        const jitter = Math.floor(Math.random() * Math.max(1, Math.floor(baseDelayMs * 0.25)));
        const delayMs = baseDelayMs * Math.pow(2, attempt) + jitter;
        attempt += 1;
        await sleep(delayMs);
        continue;
      }

      if (error instanceof AppError) {
        throw error;
      }

      if (isRateLimitError(error)) {
        throw new AppError(
          "Gemini embedding rate limit reached. Please retry shortly.",
          429,
          "GEMINI_RATE_LIMITED"
        );
      }

      throw new AppError(
        "Failed to generate embeddings with Gemini API.",
        502,
        "GEMINI_EMBEDDING_FAILED"
      );
    }
  }
}

/**
 * Generates L2-normalized document embeddings in batches using Gemini's
 * RETRIEVAL_DOCUMENT task type.
 */
export async function embedDocumentChunks(
  texts: string[],
  options: GeminiEmbeddingOptions = {}
): Promise<number[][]> {
  if (texts.length === 0) {
    return [];
  }

  for (const text of texts) {
    if (!text.trim()) {
      throw new AppError(
        "Cannot generate an embedding for an empty text chunk.",
        400,
        "EMPTY_CHUNK_TEXT"
      );
    }
  }

  const model = options.model ?? env.geminiEmbeddingModel;
  const dimensions = options.dimensions ?? env.geminiEmbeddingDimensions;
  const batchSize = options.batchSize ?? env.geminiEmbeddingBatchSize;
  const maxRetries = options.maxRetries ?? DEFAULT_MAX_RETRIES;
  const baseDelayMs = options.baseDelayMs ?? DEFAULT_BASE_DELAY_MS;
  const sleep = options.sleep ?? defaultSleep;
  const client = options.client ?? createClient(options.apiKey ?? env.geminiApiKey);

  const results: number[][] = [];
  for (let index = 0; index < texts.length; index += batchSize) {
    const batch = texts.slice(index, index + batchSize);
    const batchEmbeddings = await embedBatchWithRetry(
      client,
      batch,
      "RETRIEVAL_DOCUMENT",
      model,
      dimensions,
      maxRetries,
      baseDelayMs,
      sleep
    );
    results.push(...batchEmbeddings);
  }

  return results;
}

/**
 * Generates a single L2-normalized search query embedding using Gemini's
 * RETRIEVAL_QUERY task type.
 */
export async function embedSearchQuery(
  query: string,
  options: GeminiEmbeddingOptions = {}
): Promise<number[]> {
  const trimmed = query.trim();
  if (!trimmed) {
    throw new AppError("Search query cannot be empty.", 400, "INVALID_SEARCH_QUERY");
  }

  const model = options.model ?? env.geminiEmbeddingModel;
  const dimensions = options.dimensions ?? env.geminiEmbeddingDimensions;
  const maxRetries = options.maxRetries ?? DEFAULT_MAX_RETRIES;
  const baseDelayMs = options.baseDelayMs ?? DEFAULT_BASE_DELAY_MS;
  const sleep = options.sleep ?? defaultSleep;
  const client = options.client ?? createClient(options.apiKey ?? env.geminiApiKey);

  const [embedding] = await embedBatchWithRetry(
    client,
    [trimmed],
    "RETRIEVAL_QUERY",
    model,
    dimensions,
    maxRetries,
    baseDelayMs,
    sleep
  );

  return embedding;
}

import dotenv from "dotenv";
import path from "node:path";
import {
  DEFAULT_DOCUMENT_MAX_FILE_SIZE_BYTES,
  DEFAULT_EMBEDDING_DIMENSIONS,
} from "@virallens/shared";

dotenv.config({ path: path.resolve(process.cwd(), ".env") });

interface EnvConfig {
  port: number;
  nodeEnv: "development" | "production" | "test";
  corsOrigins: string[];
  supabaseUrl: string;
  supabaseServiceRoleKey: string;
  geminiApiKey: string;
  geminiEmbeddingModel: string;
  geminiEmbeddingDimensions: number;
  geminiEmbeddingBatchSize: number;
  geminiGenerationModel: string;
  ragRetrievalLimit: number;
  ragMaxContextChars: number;
  ragHistoryWindow: number;
  documentMaxFileSizeBytes: number;
  documentChunkSize: number;
  documentChunkOverlap: number;
}
const MAX_DOCUMENT_MAX_FILE_SIZE_MB = 200;
const DEFAULT_DOCUMENT_CHUNK_SIZE = 1200;
const DEFAULT_DOCUMENT_CHUNK_OVERLAP = 120;
const MAX_DOCUMENT_CHUNK_SIZE = 10000;
const DEFAULT_GEMINI_EMBEDDING_MODEL = "gemini-embedding-001";
const DEFAULT_GEMINI_EMBEDDING_BATCH_SIZE = 20;
const DEFAULT_GEMINI_GENERATION_MODEL = "gemini-3.5-flash-lite";
const DEFAULT_RAG_RETRIEVAL_LIMIT = 6;
const DEFAULT_RAG_MAX_CONTEXT_CHARS = 12000;
const DEFAULT_RAG_HISTORY_WINDOW = 6;

function parseDocumentMaxFileSizeBytes(value: string | undefined): number {
  const parsed =
    value === undefined
      ? DEFAULT_DOCUMENT_MAX_FILE_SIZE_BYTES / (1024 * 1024)
      : Number(value);
  return Number.isFinite(parsed) && parsed > 0
    ? Math.floor(parsed * 1024 * 1024)
    : Number.NaN;
}

function parseInteger(value: string | undefined, fallback: number): number {
  const trimmed = value?.trim();
  if (!trimmed) {
    return fallback;
  }
  const parsed = Number(trimmed);
  return Number.isInteger(parsed) ? parsed : Number.NaN;
}

function parsePort(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 && parsed <= 65535
    ? parsed
    : fallback;
}

function parseNodeEnv(
  value: string | undefined
): "development" | "production" | "test" {
  if (value === "production" || value === "test") {
    return value;
  }
  return "development";
}

function parseCorsOrigins(value: string | undefined): string[] {
  const raw = value?.trim() || "http://localhost:3000";
  return raw
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
}

function isValidHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

function isLocalDevelopment(
  nodeEnv: "development" | "production" | "test"
): boolean {
  return nodeEnv !== "production";
}

export const env: EnvConfig = {
  port: parsePort(process.env.PORT, 5000),
  nodeEnv: parseNodeEnv(process.env.NODE_ENV),
  corsOrigins: parseCorsOrigins(process.env.CORS_ORIGIN),
  supabaseUrl: process.env.SUPABASE_URL?.trim() || "",
  supabaseServiceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || "",
  geminiApiKey: process.env.GEMINI_API_KEY?.trim() || "",
  geminiEmbeddingModel:
    process.env.GEMINI_EMBEDDING_MODEL?.trim() || DEFAULT_GEMINI_EMBEDDING_MODEL,
  geminiEmbeddingDimensions: parseInteger(
    process.env.GEMINI_EMBEDDING_DIMENSIONS,
    DEFAULT_EMBEDDING_DIMENSIONS
  ),
  geminiEmbeddingBatchSize: parseInteger(
    process.env.GEMINI_EMBEDDING_BATCH_SIZE,
    DEFAULT_GEMINI_EMBEDDING_BATCH_SIZE
  ),
  geminiGenerationModel:
    process.env.GEMINI_GENERATION_MODEL?.trim() || DEFAULT_GEMINI_GENERATION_MODEL,
  ragRetrievalLimit: parseInteger(
    process.env.RAG_RETRIEVAL_LIMIT,
    DEFAULT_RAG_RETRIEVAL_LIMIT
  ),
  ragMaxContextChars: parseInteger(
    process.env.RAG_MAX_CONTEXT_CHARS,
    DEFAULT_RAG_MAX_CONTEXT_CHARS
  ),
  ragHistoryWindow: parseInteger(
    process.env.RAG_HISTORY_WINDOW,
    DEFAULT_RAG_HISTORY_WINDOW
  ),
  documentMaxFileSizeBytes: parseDocumentMaxFileSizeBytes(
    process.env.DOCUMENT_MAX_FILE_SIZE_MB
  ),
  documentChunkSize: parseInteger(
    process.env.DOCUMENT_CHUNK_SIZE,
    DEFAULT_DOCUMENT_CHUNK_SIZE
  ),
  documentChunkOverlap: parseInteger(
    process.env.DOCUMENT_CHUNK_OVERLAP,
    DEFAULT_DOCUMENT_CHUNK_OVERLAP
  ),
};

/**
 * Validates required backend environment variables at startup.
 * Never logs secret values.
 */
export function validateEnv(): void {
  const issues: string[] = [];

  if (!env.supabaseUrl) {
    issues.push("SUPABASE_URL is missing");
  } else if (!isValidHttpUrl(env.supabaseUrl)) {
    issues.push("SUPABASE_URL must be a valid http(s) URL");
  }

  if (!env.supabaseServiceRoleKey) {
    issues.push("SUPABASE_SERVICE_ROLE_KEY is missing");
  }

  if (
    !Number.isFinite(env.documentMaxFileSizeBytes) ||
    env.documentMaxFileSizeBytes < 1 ||
    env.documentMaxFileSizeBytes >
      MAX_DOCUMENT_MAX_FILE_SIZE_MB * 1024 * 1024
  ) {
    issues.push(
      `DOCUMENT_MAX_FILE_SIZE_MB must be greater than 0 and no more than ${MAX_DOCUMENT_MAX_FILE_SIZE_MB}`
    );
  }

  if (
    !Number.isInteger(env.documentChunkSize) ||
    env.documentChunkSize < 200 ||
    env.documentChunkSize > MAX_DOCUMENT_CHUNK_SIZE
  ) {
    issues.push(
      `DOCUMENT_CHUNK_SIZE must be an integer between 200 and ${MAX_DOCUMENT_CHUNK_SIZE}`
    );
  }

  if (
    !Number.isInteger(env.documentChunkOverlap) ||
    env.documentChunkOverlap < 0 ||
    env.documentChunkOverlap >= env.documentChunkSize
  ) {
    issues.push(
      "DOCUMENT_CHUNK_OVERLAP must be a non-negative integer smaller than DOCUMENT_CHUNK_SIZE"
    );
  }

  if (
    !Number.isInteger(env.geminiEmbeddingDimensions) ||
    env.geminiEmbeddingDimensions < 128 ||
    env.geminiEmbeddingDimensions > 3072
  ) {
    issues.push(
      "GEMINI_EMBEDDING_DIMENSIONS must be an integer between 128 and 3072"
    );
  }

  if (
    !Number.isInteger(env.geminiEmbeddingBatchSize) ||
    env.geminiEmbeddingBatchSize < 1 ||
    env.geminiEmbeddingBatchSize > 100
  ) {
    issues.push(
      "GEMINI_EMBEDDING_BATCH_SIZE must be an integer between 1 and 100"
    );
  }

  if (env.corsOrigins.length === 0) {
    issues.push("CORS_ORIGIN is missing");
  } else {
    for (const origin of env.corsOrigins) {
      if (origin === "*") {
        if (!isLocalDevelopment(env.nodeEnv)) {
          issues.push("CORS_ORIGIN must not use wildcard origin in production");
        }
      } else if (!isValidHttpUrl(origin)) {
        issues.push(`CORS_ORIGIN contains invalid URL: ${origin}`);
      }
    }
  }

  if (issues.length > 0) {
    throw new Error(
      `Invalid server environment configuration:\n - ${issues.join("\n - ")}\nCheck apps/server/.env against apps/server/.env.example.`
    );
  }
}

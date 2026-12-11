import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  SemanticSearchResultItem,
} from "@virallens/shared";
import { getSupabaseAdmin } from "../config/supabase";
import { AppError } from "../utils/AppError";
import {
  embedSearchQuery,
  formatPgVector,
  type GeminiEmbeddingOptions,
} from "./geminiEmbeddings.service";

export const DEFAULT_SEARCH_LIMIT = 5;
export const MAX_SEARCH_LIMIT = 20;
export const MAX_SEARCH_QUERY_LENGTH = 2000;
export const DEFAULT_MIN_SIMILARITY = 0.2;

export interface SemanticSearchInput {
  userId: string;
  query: string;
  documentId?: string;
  limit?: number;
  minSimilarity?: number;
}

export interface SemanticSearchOptions {
  supabase?: SupabaseClient;
  embedQuery?: (
    query: string,
    options?: GeminiEmbeddingOptions
  ) => Promise<number[]>;
}

interface MatchDocumentChunkRow {
  chunk_id: string;
  document_id: string;
  filename: string;
  chunk_index: number;
  content: string;
  page_start: number;
  page_end: number;
  similarity: number;
}

/**
 * Performs owner-scoped semantic search across processed document chunks
 * using Gemini query embeddings and pgvector cosine similarity.
 */
export async function searchUserDocuments(
  input: SemanticSearchInput,
  options: SemanticSearchOptions = {}
): Promise<{ query: string; results: SemanticSearchResultItem[]; total: number }> {
  const supabase = options.supabase ?? getSupabaseAdmin();
  const embedQueryFn = options.embedQuery ?? embedSearchQuery;

  const trimmedQuery = input.query.trim();
  if (!trimmedQuery) {
    throw new AppError("Search query is required.", 400, "INVALID_SEARCH_QUERY");
  }
  if (trimmedQuery.length > MAX_SEARCH_QUERY_LENGTH) {
    throw new AppError(
      `Search query must be at most ${MAX_SEARCH_QUERY_LENGTH} characters.`,
      400,
      "INVALID_SEARCH_QUERY"
    );
  }

  const limit = input.limit ?? DEFAULT_SEARCH_LIMIT;
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_SEARCH_LIMIT) {
    throw new AppError(
      `Search limit must be an integer between 1 and ${MAX_SEARCH_LIMIT}.`,
      400,
      "INVALID_SEARCH_LIMIT"
    );
  }

  const minSimilarity = input.minSimilarity ?? DEFAULT_MIN_SIMILARITY;
  if (!Number.isFinite(minSimilarity) || minSimilarity < -1 || minSimilarity > 1) {
    throw new AppError(
      "minSimilarity must be a number between -1 and 1.",
      400,
      "INVALID_SEARCH_THRESHOLD"
    );
  }

  // Verify document ownership when scoping to a specific document.
  if (input.documentId) {
    const { data: ownedDocument, error: docError } = await supabase
      .from("documents")
      .select("id")
      .eq("id", input.documentId)
      .eq("user_id", input.userId)
      .maybeSingle<{ id: string }>();

    if (docError) {
      throw new AppError(
        "Could not verify document access.",
        500,
        "SEMANTIC_SEARCH_FAILED"
      );
    }

    if (!ownedDocument) {
      throw new AppError("Document not found", 404, "DOCUMENT_NOT_FOUND");
    }
  }

  const queryEmbedding = await embedQueryFn(trimmedQuery);

  const { data, error } = await supabase.rpc("match_document_chunks", {
    p_user_id: input.userId,
    p_query_embedding: formatPgVector(queryEmbedding),
    p_match_count: limit,
    p_document_id: input.documentId ?? null,
    p_min_similarity: minSimilarity,
  });

  if (error || !Array.isArray(data)) {
    throw new AppError(
      "Semantic search could not be completed. Please try again.",
      500,
      "SEMANTIC_SEARCH_FAILED"
    );
  }

  const results: SemanticSearchResultItem[] = (
    data as MatchDocumentChunkRow[]
  ).map((row) => ({
    chunkId: row.chunk_id,
    documentId: row.document_id,
    filename: row.filename,
    chunkIndex: row.chunk_index,
    content: row.content,
    pageStart: row.page_start,
    pageEnd: row.page_end,
    similarity: Number(row.similarity),
  }));

  return {
    query: trimmedQuery,
    results,
    total: results.length,
  };
}

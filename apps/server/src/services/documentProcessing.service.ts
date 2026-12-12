import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { DocumentChunk, DocumentMetadata } from "@virallens/shared";
import { env } from "../config/env";
import { getSupabaseAdmin } from "../config/supabase";
import { AppError } from "../utils/AppError";
import {
  DOCUMENT_COLUMNS,
  mapDocument,
  type DocumentRow,
} from "./documents.service";
import { chunkPdfPages } from "./documentChunking.service";
import {
  embedDocumentChunks,
  formatPgVector,
  type GeminiEmbeddingOptions,
} from "./geminiEmbeddings.service";
import { PdfExtractionError, openPdfPageReader } from "./pdfExtraction.service";

const DOCUMENTS_BUCKET = "user-documents";
const CHUNK_INSERT_BATCH_SIZE = 50;
const STALE_PROCESSING_AFTER_MS = 30 * 60 * 1000;

export interface ProcessDocumentOptions {
  embedChunks?: (
    texts: string[],
    options?: GeminiEmbeddingOptions
  ) => Promise<number[][]>;
  embeddingModel?: string;
  embeddingDimensions?: number;
  embeddingBatchSize?: number;
}

interface DocumentChunkRow {
  id: string;
  chunk_index: number;
  content: string;
  page_start: number;
  page_end: number;
  metadata: Record<string, unknown>;
  created_at: string;
}

interface PersistedChunkForEmbedding {
  id: string;
  chunk_index: number;
  content: string;
}

function mapDocumentChunk(row: DocumentChunkRow): DocumentChunk {
  return {
    id: row.id,
    chunkIndex: row.chunk_index,
    content: row.content,
    pageStart: row.page_start,
    pageEnd: row.page_end,
    metadata: row.metadata,
    createdAt: row.created_at,
  };
}

function getProcessingErrorMessage(error: unknown): string {
  if (error instanceof PdfExtractionError) {
    return error.message;
  }
  if (error instanceof AppError) {
    if (error.code === "DOCUMENT_STORAGE_READ_FAILED") {
      return "The stored PDF could not be retrieved. Please retry processing.";
    }
    if (error.code === "DOCUMENT_CHUNKS_SAVE_FAILED") {
      return "The extracted text could not be saved. Please retry processing.";
    }
    if (error.code === "GEMINI_NOT_CONFIGURED") {
      return "Embedding generation is not configured on the server. Set GEMINI_API_KEY and retry.";
    }
    if (error.code === "GEMINI_RATE_LIMITED") {
      return "Gemini API rate limit reached while generating embeddings. Please retry shortly.";
    }
    if (
      error.code === "GEMINI_EMBEDDING_FAILED" ||
      error.code === "GEMINI_INVALID_EMBEDDING" ||
      error.code === "GEMINI_INVALID_EMBEDDING_DIMENSION" ||
      error.code === "DOCUMENT_EMBEDDINGS_SAVE_FAILED" ||
      error.code === "DOCUMENT_EMBEDDINGS_INCOMPLETE"
    ) {
      return "Vector embeddings could not be generated for all chunks. Please retry processing.";
    }
  }
  return "Document processing failed unexpectedly. Please retry processing.";
}

async function setProcessingFailed(
  userId: string,
  documentId: string,
  generationId: string,
  message: string,
  pagesCount: number | null,
  pagesWithoutText: number[],
  supabase: SupabaseClient
): Promise<DocumentMetadata> {
  const { error: cleanupError } = await supabase
    .from("document_chunks")
    .delete()
    .eq("document_id", documentId)
    .eq("user_id", userId)
    .eq("generation_id", generationId);

  if (cleanupError) {
    throw new AppError(
      "Processing failed and incomplete text could not be cleaned up. Contact support.",
      500,
      "DOCUMENT_CHUNK_CLEANUP_FAILED"
    );
  }

  const { data, error } = await supabase
    .from("documents")
    .update({
      status: "failed",
      processing_error: message,
      processing_started_at: null,
      active_chunk_generation_id: null,
      pages_count: pagesCount,
      chunks_count: 0,
      embeddings_count: 0,
      embedding_model: null,
      embedding_dimensions: null,
      pages_without_text: pagesWithoutText,
    })
    .eq("id", documentId)
    .eq("user_id", userId)
    .eq("active_chunk_generation_id", generationId)
    .select(DOCUMENT_COLUMNS)
    .maybeSingle<DocumentRow>();

  if (error || !data) {
    throw new AppError(
      "Processing failed, but its status could not be saved. Refresh the document list or contact support.",
      500,
      "DOCUMENT_PROCESSING_STATUS_FAILED"
    );
  }

  return mapDocument(data);
}

export async function processUserDocument(
  userId: string,
  documentId: string,
  supabase: SupabaseClient = getSupabaseAdmin(),
  options: ProcessDocumentOptions = {}
): Promise<DocumentMetadata> {
  const embedChunksFn = options.embedChunks ?? embedDocumentChunks;
  const embeddingModel = options.embeddingModel ?? env.geminiEmbeddingModel;
  const embeddingDimensions =
    options.embeddingDimensions ?? env.geminiEmbeddingDimensions;
  const embeddingBatchSize =
    options.embeddingBatchSize ?? env.geminiEmbeddingBatchSize;

  const { data: existingDocument, error: lookupError } = await supabase
    .from("documents")
    .select(DOCUMENT_COLUMNS)
    .eq("id", documentId)
    .eq("user_id", userId)
    .maybeSingle<DocumentRow>();

  if (lookupError) {
    throw new AppError(
      "The document could not be loaded for processing.",
      500,
      "DOCUMENT_PROCESSING_LOOKUP_FAILED"
    );
  }
  if (!existingDocument) {
    throw new AppError("Document not found", 404, "DOCUMENT_NOT_FOUND");
  }
  if (existingDocument.status === "uploading") {
    throw new AppError(
      "The PDF upload has not finished yet.",
      409,
      "DOCUMENT_UPLOAD_IN_PROGRESS"
    );
  }

  const generationId = randomUUID();
  const staleProcessingBefore = new Date(
    Date.now() - STALE_PROCESSING_AFTER_MS
  ).toISOString();

  // Atomically claim the document unless it is actively extracting/embedding/processing
  // (or its previous processing lock has gone stale).
  const { data: claimedDocument, error: claimError } = await supabase
    .from("documents")
    .update({
      status: "extracting",
      processing_error: null,
      processing_started_at: new Date().toISOString(),
      pages_count: null,
      chunks_count: 0,
      embeddings_count: 0,
      embedding_model: null,
      embedding_dimensions: null,
      pages_without_text: [],
      active_chunk_generation_id: generationId,
    })
    .eq("id", documentId)
    .eq("user_id", userId)
    .or(
      `and(status.neq.extracting,status.neq.embedding,status.neq.processing),processing_started_at.lt.${staleProcessingBefore}`
    )
    .select(DOCUMENT_COLUMNS)
    .maybeSingle<DocumentRow>();

  if (claimError) {
    throw new AppError(
      "The document could not be claimed for processing.",
      500,
      "DOCUMENT_PROCESSING_CLAIM_FAILED"
    );
  }
  if (!claimedDocument) {
    throw new AppError(
      "This document is already being processed.",
      409,
      "DOCUMENT_PROCESSING_IN_PROGRESS"
    );
  }

  let pagesCount: number | null = null;
  const pagesWithoutText: number[] = [];
  let reader: Awaited<ReturnType<typeof openPdfPageReader>> | null = null;
  let processingError: unknown;
  let chunksCount = 0;
  let embeddingsCount = 0;

  try {
    // Remove stale chunks and their embeddings before generating the new generation.
    const { error: staleChunksError } = await supabase
      .from("document_chunks")
      .delete()
      .eq("document_id", documentId)
      .eq("user_id", userId);

    if (staleChunksError) {
      throw new AppError(
        "Previous document text could not be cleared.",
        500,
        "DOCUMENT_CHUNK_CLEANUP_FAILED"
      );
    }

    const { data: storedPdf, error: storageError } = await supabase.storage
      .from(DOCUMENTS_BUCKET)
      .download(existingDocument.storage_path);

    if (storageError || !storedPdf) {
      throw new AppError(
        "The stored PDF could not be retrieved.",
        502,
        "DOCUMENT_STORAGE_READ_FAILED"
      );
    }

    const buffer = Buffer.from(await storedPdf.arrayBuffer());
    reader = await openPdfPageReader(buffer);
    pagesCount = reader.pageCount;

    const pages = async function* () {
      for await (const page of reader!.pages) {
        pagesCount = page.pageCount;
        if (!page.text.trim()) {
          pagesWithoutText.push(page.pageNumber);
        }
        yield page;
      }
    };

    let batch: Array<{
      document_id: string;
      user_id: string;
      generation_id: string;
      chunk_index: number;
      content: string;
      page_start: number;
      page_end: number;
      metadata: Record<string, never>;
    }> = [];

    const saveBatch = async () => {
      if (batch.length === 0) {
        return;
      }
      const { error } = await supabase.from("document_chunks").insert(batch);
      if (error) {
        throw new AppError(
          "The extracted text could not be saved.",
          500,
          "DOCUMENT_CHUNKS_SAVE_FAILED"
        );
      }
      chunksCount += batch.length;
      batch = [];
    };

    for await (const chunk of chunkPdfPages(pages(), {
      chunkSize: env.documentChunkSize,
      overlap: env.documentChunkOverlap,
    })) {
      batch.push({
        document_id: documentId,
        user_id: userId,
        generation_id: generationId,
        chunk_index: chunk.chunkIndex,
        content: chunk.content,
        page_start: chunk.pageStart,
        page_end: chunk.pageEnd,
        metadata: {},
      });
      if (batch.length >= CHUNK_INSERT_BATCH_SIZE) {
        await saveBatch();
      }
    }
    await saveBatch();

    if (chunksCount === 0) {
      throw new PdfExtractionError(
        "PDF_NO_EXTRACTABLE_TEXT",
        "No selectable text was found. This PDF may be scanned or image-only; OCR is not available in this phase."
      );
    }
  } catch (error) {
    console.error("[Insighter] Document extraction failed:", {
      errorName: error instanceof Error ? error.name : "UnknownError",
      errorMessage: error instanceof Error ? error.message : String(error),
      errorStack: error instanceof Error ? error.stack : undefined,
      documentId,
    });

    processingError = error;
  }

  if (reader) {
    try {
      await reader.close();
    } catch (error) {
      processingError ??= error;
    }
  }

  if (processingError) {
    return setProcessingFailed(
      userId,
      documentId,
      generationId,
      getProcessingErrorMessage(processingError),
      pagesCount,
      pagesWithoutText,
      supabase
    );
  }

  // Transition document to "embedding" stage now that chunks are safely persisted.
  try {
    const { data: embeddingStageDoc, error: embeddingStageError } = await supabase
      .from("documents")
      .update({
        status: "embedding",
        pages_count: pagesCount,
        chunks_count: chunksCount,
        pages_without_text: pagesWithoutText,
      })
      .eq("id", documentId)
      .eq("user_id", userId)
      .eq("status", "extracting")
      .eq("active_chunk_generation_id", generationId)
      .select(DOCUMENT_COLUMNS)
      .maybeSingle<DocumentRow>();

    if (embeddingStageError || !embeddingStageDoc) {
      throw new AppError(
        "Document status could not advance to embedding generation.",
        500,
        "DOCUMENT_PROCESSING_STATUS_FAILED"
      );
    }

    // Fetch only persisted chunks for this generation that do not yet have an embedding.
    // This prevents duplicate embedding requests on the same chunk.
    const { data: unembeddedChunks, error: fetchChunksError } = await supabase
      .from("document_chunks")
      .select("id, chunk_index, content")
      .eq("document_id", documentId)
      .eq("user_id", userId)
      .eq("generation_id", generationId)
      .is("embedding", null)
      .order("chunk_index", { ascending: true });

    if (fetchChunksError || !unembeddedChunks) {
      throw new AppError(
        "Persisted document chunks could not be loaded for embedding.",
        500,
        "DOCUMENT_CHUNKS_FETCH_FAILED"
      );
    }

    const chunksToEmbed = unembeddedChunks as PersistedChunkForEmbedding[];
    if (chunksToEmbed.length > 0) {
      const vectors = await embedChunksFn(
        chunksToEmbed.map((chunk) => chunk.content),
        {
          model: embeddingModel,
          dimensions: embeddingDimensions,
          batchSize: embeddingBatchSize,
        }
      );

      if (vectors.length !== chunksToEmbed.length) {
        throw new AppError(
          "Embedding count did not match persisted chunk count.",
          502,
          "DOCUMENT_EMBEDDINGS_INCOMPLETE"
        );
      }

      const embeddedAt = new Date().toISOString();
      for (let i = 0; i < chunksToEmbed.length; i += 1) {
        const chunk = chunksToEmbed[i];
        const vector = vectors[i];

        if (!vector || vector.length !== embeddingDimensions) {
          throw new AppError(
            "Embedding vector dimension mismatch.",
            502,
            "GEMINI_INVALID_EMBEDDING_DIMENSION"
          );
        }

        const { error: updateChunkError } = await supabase
          .from("document_chunks")
          .update({
            embedding: formatPgVector(vector),
            embedding_model: embeddingModel,
            embedded_at: embeddedAt,
          })
          .eq("id", chunk.id)
          .eq("document_id", documentId)
          .eq("user_id", userId)
          .eq("generation_id", generationId);

        if (updateChunkError) {
          throw new AppError(
            "Generated embeddings could not be saved.",
            500,
            "DOCUMENT_EMBEDDINGS_SAVE_FAILED"
          );
        }

        embeddingsCount += 1;
      }
    }

    // Verify all chunks in the active generation have embeddings before marking ready.
    const { count: remainingNullCount, error: verifyError } = await supabase
      .from("document_chunks")
      .select("id", { count: "exact", head: true })
      .eq("document_id", documentId)
      .eq("user_id", userId)
      .eq("generation_id", generationId)
      .is("embedding", null);

    if (verifyError || (remainingNullCount ?? 0) > 0) {
      throw new AppError(
        "Some document chunks are missing embeddings.",
        500,
        "DOCUMENT_EMBEDDINGS_INCOMPLETE"
      );
    }
    } catch (error) {
    console.error("[Insighter] Document embedding failed:", {
      errorName: error instanceof Error ? error.name : "UnknownError",
      errorMessage: error instanceof Error ? error.message : String(error),
      errorStack: error instanceof Error ? error.stack : undefined,
      documentId,
    });

    return setProcessingFailed(
      userId,
      documentId,
      generationId,
      getProcessingErrorMessage(error),
      pagesCount,
      pagesWithoutText,
      supabase
    );
  }

  const { data: readyDocument, error: updateError } = await supabase
    .from("documents")
    .update({
      status: "ready",
      processing_error: null,
      processing_started_at: null,
      active_chunk_generation_id: generationId,
      pages_count: pagesCount,
      chunks_count: chunksCount,
      embeddings_count: embeddingsCount,
      embedding_model: embeddingModel,
      embedding_dimensions: embeddingDimensions,
      pages_without_text: pagesWithoutText,
    })
    .eq("id", documentId)
    .eq("user_id", userId)
    .eq("status", "embedding")
    .eq("active_chunk_generation_id", generationId)
    .select(DOCUMENT_COLUMNS)
    .maybeSingle<DocumentRow>();

  if (updateError || !readyDocument) {
    return setProcessingFailed(
      userId,
      documentId,
      generationId,
      "Document processing could not be finalized. Please retry processing.",
      pagesCount,
      pagesWithoutText,
      supabase
    );
  }

  return mapDocument(readyDocument);
}

export async function listUserDocumentChunks(
  userId: string,
  documentId: string,
  limit: number,
  offset: number,
  supabase: SupabaseClient = getSupabaseAdmin()
): Promise<{ chunks: DocumentChunk[]; total: number }> {
  const { data: document, error: documentError } = await supabase
    .from("documents")
    .select("status, active_chunk_generation_id")
    .eq("id", documentId)
    .eq("user_id", userId)
    .maybeSingle<{
      status: DocumentMetadata["status"];
      active_chunk_generation_id: string | null;
    }>();

  if (documentError) {
    throw new AppError(
      "The document could not be loaded.",
      500,
      "DOCUMENT_FETCH_FAILED"
    );
  }
  if (!document) {
    throw new AppError("Document not found", 404, "DOCUMENT_NOT_FOUND");
  }
  if (
    (document.status !== "ready" && document.status !== "processed") ||
    !document.active_chunk_generation_id
  ) {
    throw new AppError(
      "Extracted text is not available for this document.",
      409,
      "DOCUMENT_NOT_PROCESSED"
    );
  }

  const { data, error, count } = await supabase
    .from("document_chunks")
    .select(
      "id, chunk_index, content, page_start, page_end, metadata, created_at",
      { count: "exact" }
    )
    .eq("document_id", documentId)
    .eq("user_id", userId)
    .eq("generation_id", document.active_chunk_generation_id)
    .order("chunk_index", { ascending: true })
    .range(offset, offset + limit - 1);

  if (error || !data) {
    throw new AppError(
      "Extracted text could not be loaded.",
      500,
      "DOCUMENT_CHUNKS_FETCH_FAILED"
    );
  }

  return {
    chunks: (data as DocumentChunkRow[]).map(mapDocumentChunk),
    total: count ?? 0,
  };
}

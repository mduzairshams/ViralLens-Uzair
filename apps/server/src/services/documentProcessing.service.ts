import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  DocumentChunk,
  DocumentMetadata,
} from "@virallens/shared";
import { env } from "../config/env";
import { getSupabaseAdmin } from "../config/supabase";
import { AppError } from "../utils/AppError";
import {
  DOCUMENT_COLUMNS,
  mapDocument,
  type DocumentRow,
} from "./documents.service";
import { chunkPdfPages } from "./documentChunking.service";
import { PdfExtractionError, openPdfPageReader } from "./pdfExtraction.service";

const DOCUMENTS_BUCKET = "user-documents";
const CHUNK_INSERT_BATCH_SIZE = 50;
const STALE_PROCESSING_AFTER_MS = 30 * 60 * 1000;

interface DocumentChunkRow {
  id: string;
  chunk_index: number;
  content: string;
  page_start: number;
  page_end: number;
  metadata: Record<string, unknown>;
  created_at: string;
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
  if (error instanceof AppError && error.code === "DOCUMENT_STORAGE_READ_FAILED") {
    return "The stored PDF could not be retrieved. Please retry processing.";
  }
  if (error instanceof AppError && error.code === "DOCUMENT_CHUNKS_SAVE_FAILED") {
    return "The extracted text could not be saved. Please retry processing.";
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
      pages_without_text: pagesWithoutText,
    })
    .eq("id", documentId)
    .eq("user_id", userId)
    .eq("status", "processing")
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
  supabase: SupabaseClient = getSupabaseAdmin()
): Promise<DocumentMetadata> {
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
  const { data: claimedDocument, error: claimError } = await supabase
    .from("documents")
    .update({
      status: "processing",
      processing_error: null,
      processing_started_at: new Date().toISOString(),
      pages_count: null,
      chunks_count: 0,
      pages_without_text: [],
      active_chunk_generation_id: generationId,
    })
    .eq("id", documentId)
    .eq("user_id", userId)
    .or(
      `status.neq.processing,processing_started_at.lt.${staleProcessingBefore}`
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

  try {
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

  const { data: processedDocument, error: updateError } = await supabase
    .from("documents")
    .update({
      status: "processed",
      processing_error: null,
      processing_started_at: null,
      active_chunk_generation_id: generationId,
      pages_count: pagesCount,
      chunks_count: chunksCount,
      pages_without_text: pagesWithoutText,
    })
    .eq("id", documentId)
    .eq("user_id", userId)
    .eq("status", "processing")
    .eq("active_chunk_generation_id", generationId)
    .select(DOCUMENT_COLUMNS)
    .maybeSingle<DocumentRow>();

  if (updateError || !processedDocument) {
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

  return mapDocument(processedDocument);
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
  if (document.status !== "processed" || !document.active_chunk_generation_id) {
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

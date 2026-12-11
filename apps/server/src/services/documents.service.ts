import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { DocumentMetadata, DocumentStatus } from "@virallens/shared";
import { env } from "../config/env";
import { getSupabaseAdmin } from "../config/supabase";
import { AppError } from "../utils/AppError";
import type { PdfUploadInput } from "../utils/pdfValidation";

const DOCUMENTS_BUCKET = "user-documents";
export const DOCUMENT_COLUMNS =
  "id, filename, mime_type, file_size, status, processing_error, processing_started_at, pages_count, chunks_count, embeddings_count, embedding_model, pages_without_text, active_chunk_generation_id, storage_path, created_at, updated_at";

export interface DocumentRow {
  id: string;
  filename: string;
  mime_type: string;
  file_size: number;
  status: DocumentStatus;
  processing_error: string | null;
  processing_started_at: string | null;
  pages_count: number | null;
  chunks_count: number;
  embeddings_count: number;
  embedding_model: string | null;
  pages_without_text: number[];
  created_at: string;
  updated_at: string;
  storage_path: string;
  active_chunk_generation_id: string | null;
}

export function mapDocument(row: DocumentRow): DocumentMetadata {
  return {
    id: row.id,
    filename: row.filename,
    mimeType: row.mime_type,
    fileSize: row.file_size,
    status: row.status,
    processingError: row.processing_error,
    processingStartedAt: row.processing_started_at,
    pagesCount: row.pages_count,
    chunksCount: row.chunks_count,
    embeddingsCount: row.embeddings_count ?? 0,
    embeddingModel: row.embedding_model ?? null,
    pagesWithoutText: row.pages_without_text,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

async function removeStoredObject(
  storagePath: string,
  supabase = getSupabaseAdmin()
): Promise<boolean> {
  try {
    const { error } = await supabase.storage
      .from(DOCUMENTS_BUCKET)
      .remove([storagePath]);
    return !error;
  } catch {
    return false;
  }
}

export async function uploadDocument(
  userId: string,
  file: PdfUploadInput
): Promise<DocumentMetadata> {
  const supabase = getSupabaseAdmin();
  const id = randomUUID();
  const storagePath = `${userId}/${id}.pdf`;

  let uploadError: Error | null = null;
  try {
    const result = await supabase.storage
      .from(DOCUMENTS_BUCKET)
      .upload(storagePath, file.buffer, {
        contentType: "application/pdf",
        upsert: false,
      });
    uploadError = result.error;
  } catch {
    const cleanupSucceeded = await removeStoredObject(storagePath);
    if (!cleanupSucceeded) {
      throw new AppError(
        "The upload could not be completed and its stored file could not be removed. Contact support.",
        500,
        "UPLOAD_ROLLBACK_FAILED"
      );
    }
    throw new AppError(
      "The PDF could not be stored. Please try again.",
      502,
      "STORAGE_UPLOAD_FAILED"
    );
  }

  if (uploadError) {
    throw new AppError(
      "The PDF could not be stored. Please try again.",
      502,
      "STORAGE_UPLOAD_FAILED"
    );
  }

  let insertedDocument: DocumentRow;
  try {
    const { data, error } = await supabase
      .from("documents")
      .insert({
        id,
        user_id: userId,
        filename: file.originalname,
        storage_path: storagePath,
        mime_type: "application/pdf",
        file_size: file.buffer.byteLength,
        status: "uploaded",
      })
      .select(DOCUMENT_COLUMNS)
      .single<DocumentRow>();

    if (error || !data) {
      throw new Error("Document metadata insert failed");
    }

    insertedDocument = data;
  } catch {
    if (!(await removeStoredObject(storagePath))) {
      throw new AppError(
        "The upload could not be completed and its stored file could not be removed. Contact support.",
        500,
        "UPLOAD_ROLLBACK_FAILED"
      );
    }

    throw new AppError(
      "The document record could not be saved. The uploaded file was removed.",
      500,
      "DOCUMENT_CREATE_FAILED"
    );
  }

  return mapDocument(insertedDocument);
}

export async function listUserDocuments(
  userId: string
): Promise<DocumentMetadata[]> {
  const { data, error } = await getSupabaseAdmin()
    .from("documents")
    .select(DOCUMENT_COLUMNS)
    .eq("user_id", userId)
    .order("created_at", { ascending: false });

  if (error || !data) {
    throw new AppError(
      "Documents could not be loaded. Please try again.",
      500,
      "DOCUMENT_LIST_FAILED"
    );
  }

  return (data as DocumentRow[]).map(mapDocument);
}

export async function getUserDocument(
  userId: string,
  documentId: string
): Promise<DocumentMetadata> {
  const { data, error } = await getSupabaseAdmin()
    .from("documents")
    .select(DOCUMENT_COLUMNS)
    .eq("id", documentId)
    .eq("user_id", userId)
    .maybeSingle<DocumentRow>();

  if (error) {
    throw new AppError(
      "The document could not be loaded.",
      500,
      "DOCUMENT_FETCH_FAILED"
    );
  }

  if (!data) {
    throw new AppError("Document not found", 404, "DOCUMENT_NOT_FOUND");
  }

  return mapDocument(data);
}

export async function deleteUserDocument(
  userId: string,
  documentId: string,
  supabase: SupabaseClient = getSupabaseAdmin()
): Promise<void> {
  const { data, error: lookupError } = await supabase
    .from("documents")
    .select("id, storage_path")
    .eq("id", documentId)
    .eq("user_id", userId)
    .maybeSingle<{ id: string; storage_path: string }>();

  if (lookupError) {
    throw new AppError(
      "The document could not be deleted.",
      500,
      "DOCUMENT_DELETE_FAILED"
    );
  }

  if (!data) {
    throw new AppError("Document not found", 404, "DOCUMENT_NOT_FOUND");
  }

  if (!(await removeStoredObject(data.storage_path, supabase))) {
    throw new AppError(
      "The document file could not be removed. Its record was kept; please retry.",
      502,
      "DOCUMENT_STORAGE_DELETE_FAILED"
    );
  }

  const { error: recordError } = await supabase
    .from("documents")
    .delete()
    .eq("id", documentId)
    .eq("user_id", userId);

  if (recordError) {
    throw new AppError(
      "The file was removed, but its document record could not be cleared. Please retry.",
      500,
      "DOCUMENT_RECORD_DELETE_FAILED"
    );
  }
}


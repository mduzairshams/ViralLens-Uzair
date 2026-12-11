import type { NextFunction, Request, Response } from "express";
import type {
  DocumentChunksResponse,
  DeleteDocumentResponse,
  DocumentListResponse,
  DocumentResponse,
} from "@virallens/shared";
import {
  deleteUserDocument,
  getUserDocument,
  listUserDocuments,
  uploadDocument,
} from "../services/documents.service";
import {
  listUserDocumentChunks,
  processUserDocument,
} from "../services/documentProcessing.service";
import { env } from "../config/env";
import { AppError } from "../utils/AppError";
import { validatePdfUpload } from "../utils/pdfValidation";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function uploadDocumentController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError("Authentication required", 401, "UNAUTHORIZED");
    }
    if (!req.file) {
      throw new AppError("A PDF file is required", 400, "FILE_REQUIRED");
    }

    validatePdfUpload(req.file, env.documentMaxFileSizeBytes);
    const document = await uploadDocument(req.user.id, req.file);
    const payload: DocumentResponse = { success: true, document };
    res.status(201).json(payload);
  } catch (error) {
    next(error);
  }
}

export async function listDocumentsController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError("Authentication required", 401, "UNAUTHORIZED");
    }
    const documents = await listUserDocuments(req.user.id);
    const payload: DocumentListResponse = {
      success: true,
      documents,
      maxFileSizeBytes: env.documentMaxFileSizeBytes,
    };
    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
}

export async function getDocumentController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError("Authentication required", 401, "UNAUTHORIZED");
    }
    const documentId = req.params.id;
    if (typeof documentId !== "string" || !UUID_PATTERN.test(documentId)) {
      throw new AppError("Document not found", 404, "DOCUMENT_NOT_FOUND");
    }

    const document = await getUserDocument(req.user.id, documentId);
    const payload: DocumentResponse = { success: true, document };
    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
}

export async function processDocumentController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError("Authentication required", 401, "UNAUTHORIZED");
    }
    const documentId = req.params.id;
    if (typeof documentId !== "string" || !UUID_PATTERN.test(documentId)) {
      throw new AppError("Document not found", 404, "DOCUMENT_NOT_FOUND");
    }

    const document = await processUserDocument(req.user.id, documentId);
    const payload: DocumentResponse = { success: true, document };
    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
}

export async function getDocumentStatusController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  await getDocumentController(req, res, next);
}

export async function getDocumentChunksController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError("Authentication required", 401, "UNAUTHORIZED");
    }
    const documentId = req.params.id;
    if (typeof documentId !== "string" || !UUID_PATTERN.test(documentId)) {
      throw new AppError("Document not found", 404, "DOCUMENT_NOT_FOUND");
    }

    const rawLimit = req.query.limit;
    const rawOffset = req.query.offset;
    const limit = rawLimit === undefined ? 20 : Number(rawLimit);
    const offset = rawOffset === undefined ? 0 : Number(rawOffset);
    if (
      (typeof rawLimit !== "undefined" && typeof rawLimit !== "string") ||
      (typeof rawOffset !== "undefined" && typeof rawOffset !== "string") ||
      !Number.isSafeInteger(limit) ||
      limit < 1 ||
      limit > 50 ||
      !Number.isSafeInteger(offset) ||
      offset < 0 ||
      offset > 1_000_000
    ) {
      throw new AppError(
        "Chunk pagination values are invalid.",
        400,
        "INVALID_CHUNK_PAGINATION"
      );
    }

    const result = await listUserDocumentChunks(
      req.user.id,
      documentId,
      limit,
      offset
    );
    const payload: DocumentChunksResponse = {
      success: true,
      ...result,
      limit,
      offset,
    };
    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
}

export async function deleteDocumentController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError("Authentication required", 401, "UNAUTHORIZED");
    }
    const documentId = req.params.id;
    if (typeof documentId !== "string" || !UUID_PATTERN.test(documentId)) {
      throw new AppError("Document not found", 404, "DOCUMENT_NOT_FOUND");
    }

    await deleteUserDocument(req.user.id, documentId);
    const payload: DeleteDocumentResponse = {
      success: true,
      message: "Document deleted",
    };
    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
}

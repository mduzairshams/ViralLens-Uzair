import { extname } from "node:path";
import { AppError } from "./AppError";

export interface PdfUploadInput {
  originalname: string;
  mimetype: string;
  buffer: Buffer;
}

export function validatePdfUpload(
  file: PdfUploadInput,
  maxFileSizeBytes: number
): void {
  if (extname(file.originalname).toLowerCase() !== ".pdf") {
    throw new AppError("Only PDF files are allowed", 400, "INVALID_FILE_TYPE");
  }

  if (file.mimetype !== "application/pdf") {
    throw new AppError(
      "The uploaded file must have a PDF content type",
      400,
      "INVALID_FILE_TYPE"
    );
  }

  if (file.buffer.byteLength === 0) {
    throw new AppError("The PDF file is empty", 400, "EMPTY_FILE");
  }

  if (file.buffer.byteLength > maxFileSizeBytes) {
    throw new AppError(
      "The PDF exceeds the configured file-size limit",
      413,
      "FILE_TOO_LARGE"
    );
  }

  if (file.buffer.subarray(0, 5).toString("ascii") !== "%PDF-") {
    throw new AppError(
      "The uploaded file does not contain a valid PDF signature",
      400,
      "INVALID_PDF_SIGNATURE"
    );
  }
}

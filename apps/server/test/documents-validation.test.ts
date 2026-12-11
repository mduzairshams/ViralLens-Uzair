import assert from "node:assert/strict";
import test from "node:test";
import { AppError } from "../src/utils/AppError";
import { validatePdfUpload } from "../src/utils/pdfValidation";

const validPdf = {
  originalname: "report.PDF",
  mimetype: "application/pdf",
  buffer: Buffer.from("%PDF-1.7\ncontent"),
};

test("accepts a PDF with the expected extension, MIME type and signature", () => {
  assert.doesNotThrow(() => validatePdfUpload(validPdf, 1024));
});

test("rejects a renamed non-PDF file based on its signature", () => {
  assert.throws(
    () =>
      validatePdfUpload(
        { ...validPdf, buffer: Buffer.from("not a PDF") },
        1024
      ),
    (error: unknown) =>
      error instanceof AppError && error.code === "INVALID_PDF_SIGNATURE"
  );
});

test("rejects invalid extension, MIME type, empty and oversized files", () => {
  const invalidFiles = [
    { ...validPdf, originalname: "report.txt" },
    { ...validPdf, mimetype: "text/plain" },
    { ...validPdf, buffer: Buffer.alloc(0) },
  ];

  assert.throws(() => validatePdfUpload(invalidFiles[0], 1024), AppError);
  assert.throws(() => validatePdfUpload(invalidFiles[1], 1024), AppError);
  assert.throws(() => validatePdfUpload(invalidFiles[2], 1024), AppError);
  assert.throws(() => validatePdfUpload(validPdf, 4), (error: unknown) =>
    error instanceof AppError && error.statusCode === 413
  );
});

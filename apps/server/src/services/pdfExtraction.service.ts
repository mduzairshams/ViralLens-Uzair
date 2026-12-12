
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

import type {
  PDFDocumentProxy,
  PDFPageProxy,
} from "pdfjs-dist/types/src/pdf.js";

import {
  DOMMatrix,
  ImageData,
  Path2D,
} from "@napi-rs/canvas";

export interface ExtractedPdfPage {
  pageNumber: number;
  pageCount: number;
  text: string;
}

export type PdfExtractionErrorCode =
  | "PDF_PASSWORD_PROTECTED"
  | "PDF_NO_EXTRACTABLE_TEXT"
  | "PDF_INVALID";

export class PdfExtractionError extends Error {
  constructor(
    public readonly code: PdfExtractionErrorCode,
    message: string
  ) {
    super(message);
    this.name = "PdfExtractionError";
  }
}

interface PositionedText {
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

function mapExtractionError(error: unknown): PdfExtractionError {
  if (error instanceof PdfExtractionError) {
    return error;
  }

  if (error instanceof Error && error.name === "PasswordException") {
    return new PdfExtractionError(
      "PDF_PASSWORD_PROTECTED",
      "This PDF is password-protected. Remove its password and upload it again."
    );
  }

  return new PdfExtractionError(
    "PDF_INVALID",
    "This PDF could not be read. It may be damaged or malformed."
  );
}

function normalizeTextItem(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

function getPositionedText(items: readonly unknown[]): PositionedText[] {
  const positioned: PositionedText[] = [];

  for (const item of items) {
    if (
      typeof item !== "object" ||
      item === null ||
      !("str" in item) ||
      typeof item.str !== "string" ||
      !("transform" in item) ||
      !Array.isArray(item.transform) ||
      item.transform.length < 6 ||
      typeof item.transform[4] !== "number" ||
      typeof item.transform[5] !== "number" ||
      !("width" in item) ||
      typeof item.width !== "number" ||
      !("height" in item) ||
      typeof item.height !== "number"
    ) {
      continue;
    }

    const text = normalizeTextItem(item.str);

    if (text) {
      positioned.push({
        text,
        x: item.transform[4],
        y: item.transform[5],
        width: item.width,
        height: item.height,
      });
    }
  }

  return positioned.sort((left, right) => {
    if (left.y !== right.y) {
      return right.y - left.y;
    }

    return left.x - right.x;
  });
}

function formatPageText(items: readonly unknown[]): string {
  const positioned = getPositionedText(items);

  const lines: Array<{
    y: number;
    height: number;
    items: PositionedText[];
  }> = [];

  for (const item of positioned) {
    const currentLine = lines[lines.length - 1];
    const baselineTolerance = Math.max(
      2,
      Math.min(item.height, 12) * 0.3
    );

    if (
      !currentLine ||
      Math.abs(currentLine.y - item.y) > baselineTolerance
    ) {
      lines.push({
        y: item.y,
        height: item.height,
        items: [item],
      });
    } else {
      currentLine.items.push(item);
      currentLine.height = Math.max(currentLine.height, item.height);
    }
  }

  const heights = positioned
    .map((item) => item.height)
    .filter((height) => height > 0)
    .sort((left, right) => left - right);

  const typicalHeight = heights.length
    ? heights[Math.floor(heights.length / 2)]
    : 10;

  const paragraphGap = Math.max(8, typicalHeight * 1.7);
  let previousY: number | null = null;

  return lines
    .map((line) => {
      line.items.sort((left, right) => left.x - right.x);

      let output = "";
      let previousItem: PositionedText | null = null;

      for (const item of line.items) {
        if (previousItem) {
          const gap =
            item.x - (previousItem.x + previousItem.width);

          if (gap > Math.max(10, previousItem.height * 1.5)) {
            output += "\t";
          } else if (
            gap > Math.max(1.5, previousItem.height * 0.12)
          ) {
            output += " ";
          }
        }

        output += item.text;
        previousItem = item;
      }

      const normalizedLine = output
        .replace(/[ \t]+/g, (spacing) =>
          spacing.includes("\t") ? "\t" : " "
        )
        .trim();

      const gap =
        previousY === null ? 0 : previousY - line.y;

      previousY = line.y;

      return {
        text: normalizedLine,
        separator: gap > paragraphGap ? "\n\n" : "\n",
      };
    })
    .filter((line) => line.text.length > 0)
    .reduce((text, line, index) => {
      if (index === 0) {
        return line.text;
      }

      return `${text}${line.separator}${line.text}`;
    }, "");
}

export interface PdfPageReader {
  pageCount: number;
  pages: AsyncGenerator<ExtractedPdfPage>;
  close: () => Promise<void>;
}

export async function openPdfPageReader(
  buffer: Buffer
): Promise<PdfPageReader> {
  // Register Node.js canvas APIs before loading PDF.js.
  const globals = globalThis as unknown as Record<string, unknown>;

  globals.DOMMatrix ??= DOMMatrix;
  globals.ImageData ??= ImageData;
  globals.Path2D ??= Path2D;

  // Load PDF.js only after registering the required polyfills.
  const { getDocument, GlobalWorkerOptions } = await import(
    "pdfjs-dist/legacy/build/pdf.mjs"
  );

  // Resolve the worker from the compiled server directory.
  const workerCandidates = [
  path.resolve(__dirname, "../pdf.worker.mjs"),
  path.resolve(__dirname, "../../dist/pdf.worker.mjs"),
];

const workerPath = workerCandidates.find((candidate) =>
  fs.existsSync(candidate)
);

if (!workerPath) {
  throw new Error(
    `PDF.js worker file not found. Checked: ${workerCandidates.join(", ")}`
  );
}

GlobalWorkerOptions.workerSrc = pathToFileURL(workerPath).href;

  if (!fs.existsSync(workerPath)) {
    throw new Error(
      `PDF.js worker file not found: ${workerPath}`
    );
  }

  GlobalWorkerOptions.workerSrc = pathToFileURL(workerPath).href;

  const loadingTask = getDocument({
    data: new Uint8Array(
      buffer.buffer,
      buffer.byteOffset,
      buffer.byteLength
    ),
    isEvalSupported: false,
    useSystemFonts: true,
    verbosity: 0,
  });

  let document: PDFDocumentProxy;

  try {
    document = await loadingTask.promise;
  } catch (error) {
    console.error("[Insighter] PDF.js loading error:", {
      name: error instanceof Error ? error.name : "UnknownError",
      message: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : undefined,
      cause: error instanceof Error ? error.cause : undefined,
    });

    throw mapExtractionError(error);
  }

  async function* readPages(): AsyncGenerator<ExtractedPdfPage> {
    for (
      let pageNumber = 1;
      pageNumber <= document.numPages;
      pageNumber += 1
    ) {
      let page: PDFPageProxy | undefined;
      let text: string;

      try {
        page = await document.getPage(pageNumber);
        const content = await page.getTextContent();
        text = formatPageText(content.items);
      } catch (error) {
        throw mapExtractionError(error);
      } finally {
        page?.cleanup();
      }

      yield {
        pageNumber,
        pageCount: document.numPages,
        text,
      };
    }
  }

  return {
    pageCount: document.numPages,
    pages: readPages(),
    close: () => document.destroy(),
  };
}

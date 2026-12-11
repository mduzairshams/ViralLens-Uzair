import type { ExtractedPdfPage } from "./pdfExtraction.service";

export interface ChunkingOptions {
  chunkSize: number;
  overlap: number;
}

export interface DocumentChunkDraft {
  chunkIndex: number;
  content: string;
  pageStart: number;
  pageEnd: number;
}

function isHeading(value: string): boolean {
  const text = value.trim();
  return (
    text.length > 0 &&
    text.length <= 100 &&
    !text.includes("\t") &&
    !/[.!?;:]$/.test(text)
  );
}

function getParagraphs(text: string): string[] {
  const paragraphs = text
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);
  const bound: string[] = [];

  for (let index = 0; index < paragraphs.length; index += 1) {
    const current = paragraphs[index];
    const next = paragraphs[index + 1];
    if (next && isHeading(current)) {
      bound.push(`${current}\n\n${next}`);
      index += 1;
    } else {
      bound.push(current);
    }
  }

  return bound;
}

function splitByWords(text: string, limit: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const parts: string[] = [];
  let current = "";

  for (const word of words) {
    if (word.length > limit) {
      if (current) {
        parts.push(current);
        current = "";
      }
      for (let offset = 0; offset < word.length; offset += limit) {
        parts.push(word.slice(offset, offset + limit));
      }
      continue;
    }

    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length > limit) {
      parts.push(current);
      current = word;
    } else {
      current = candidate;
    }
  }

  if (current) {
    parts.push(current);
  }
  return parts;
}

function splitLongParagraph(text: string, limit: number): string[] {
  const sentences = text.match(/[^.!?]+(?:[.!?]+|$)/g) ?? [text];
  const sentenceParts = sentences.map((sentence) => sentence.trim()).filter(Boolean);
  const units = sentenceParts.flatMap((sentence) =>
    sentence.length > limit ? splitByWords(sentence, limit) : [sentence]
  );
  const parts: string[] = [];
  let current = "";

  for (const unit of units) {
    const candidate = current ? `${current} ${unit}` : unit;
    if (candidate.length > limit) {
      parts.push(current);
      current = unit;
    } else {
      current = candidate;
    }
  }
  if (current) {
    parts.push(current);
  }
  return parts;
}

function splitParagraph(text: string, limit: number): string[] {
  if (text.length <= limit) {
    return [text];
  }

  if (!text.includes("\n")) {
    return splitLongParagraph(text, limit);
  }

  const lines = text.split("\n").map((line) => line.trim()).filter(Boolean);
  const parts: string[] = [];
  let current = "";

  for (const line of lines) {
    const lineParts =
      line.length > limit ? splitLongParagraph(line, limit) : [line];
    for (const linePart of lineParts) {
      const candidate = current ? `${current}\n${linePart}` : linePart;
      if (candidate.length > limit) {
        parts.push(current);
        current = linePart;
      } else {
        current = candidate;
      }
    }
  }
  if (current) {
    parts.push(current);
  }
  return parts;
}

function getOverlap(text: string, maximum: number): string {
  if (maximum === 0 || text.length <= maximum) {
    return maximum === 0 ? "" : text;
  }
  let start = text.length - maximum;
  while (start < text.length && !/\s/.test(text[start])) {
    start += 1;
  }
  return text.slice(start).trim();
}

export async function* chunkPdfPages(
  pages: AsyncIterable<ExtractedPdfPage>,
  options: ChunkingOptions
): AsyncGenerator<DocumentChunkDraft> {
  if (
    !Number.isInteger(options.chunkSize) ||
    options.chunkSize < 1 ||
    !Number.isInteger(options.overlap) ||
    options.overlap < 0 ||
    options.overlap >= options.chunkSize
  ) {
    throw new RangeError("Chunk size and overlap configuration is invalid");
  }

  let content = "";
  let pageStart = 0;
  let pageEnd = 0;
  let chunkIndex = 0;

  for await (const page of pages) {
    if (!page.text.trim()) {
      continue;
    }

    for (const paragraph of getParagraphs(page.text)) {
      for (const part of splitParagraph(paragraph, options.chunkSize)) {
        const separator = content ? "\n\n" : "";
        const candidate = `${content}${separator}${part}`;

        if (content && candidate.length > options.chunkSize) {
          yield {
            chunkIndex,
            content: content.trim(),
            pageStart,
            pageEnd,
          };
          chunkIndex += 1;

          const allowedOverlap = Math.min(
            options.overlap,
            Math.max(0, options.chunkSize - part.length - 2)
          );
          content = getOverlap(content, allowedOverlap);
          pageStart = content ? pageStart : 0;
          pageEnd = content ? pageEnd : 0;
        }

        const nextContent = content
          ? `${content}${content.endsWith("\n") ? "" : "\n\n"}${part}`
          : part;
        if (nextContent.length > options.chunkSize) {
          throw new RangeError("Chunk splitting exceeded the configured size");
        }
        content = nextContent;
        pageStart = pageStart || page.pageNumber;
        pageEnd = page.pageNumber;
      }
    }
  }

  if (content.trim()) {
    yield {
      chunkIndex,
      content: content.trim(),
      pageStart,
      pageEnd,
    };
  }
}

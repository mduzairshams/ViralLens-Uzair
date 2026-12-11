import type {
  CitationSource,
  SemanticSearchResultItem,
} from "@virallens/shared";
import { env } from "../config/env";

const MAX_EXCERPT_LENGTH = 220;

export interface BuiltRagContext {
  contextText: string;
  sources: CitationSource[];
}

export function buildExcerpt(content: string): string {
  const normalized = content.replace(/\s+/g, " ").trim();
  if (normalized.length <= MAX_EXCERPT_LENGTH) {
    return normalized;
  }
  return `${normalized.slice(0, MAX_EXCERPT_LENGTH - 1).trimEnd()}…`;
}

function formatPageLabel(pageStart: number, pageEnd: number): string {
  return pageStart === pageEnd
    ? `Page ${pageStart}`
    : `Pages ${pageStart}–${pageEnd}`;
}

/**
 * Deduplicates retrieved chunks, constructs bounded grounded context for Gemini,
 * and produces verifiable CitationSource records directly from pgvector results.
 */
export function buildRagContext(
  results: SemanticSearchResultItem[],
  maxContextChars: number = env.ragMaxContextChars
): BuiltRagContext {
  if (results.length === 0) {
    return { contextText: "", sources: [] };
  }

  const seenChunkIds = new Set<string>();
  const contextBlocks: string[] = [];
  const sources: CitationSource[] = [];
  let totalChars = 0;

  for (const item of results) {
    if (seenChunkIds.has(item.chunkId)) {
      continue;
    }
    seenChunkIds.add(item.chunkId);

    const sourceNumber = sources.length + 1;
    const pageLabel = formatPageLabel(item.pageStart, item.pageEnd);
    const header = `[Source ${sourceNumber}] Document: ${item.filename} | ${pageLabel}\n`;
    const body = item.content.trim();
    const block = `${header}${body}`;

    if (contextBlocks.length > 0 && totalChars + block.length + 2 > maxContextChars) {
      break;
    }

    const boundedBlock =
      block.length > maxContextChars
        ? `${header}${body.slice(0, Math.max(100, maxContextChars - header.length))}`
        : block;

    contextBlocks.push(boundedBlock);
    totalChars += boundedBlock.length + 2;

    sources.push({
      chunkId: item.chunkId,
      documentId: item.documentId,
      filename: item.filename,
      chunkIndex: item.chunkIndex,
      pageStart: item.pageStart,
      pageEnd: item.pageEnd,
      excerpt: buildExcerpt(item.content),
      similarity: item.similarity,
    });
  }

  return {
    contextText: contextBlocks.join("\n\n---\n\n"),
    sources,
  };
}

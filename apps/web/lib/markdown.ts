const CODE_SEGMENT_PATTERN = /(```[\s\S]*?```|`[^`\n]+`)/g;
const CITATION_GROUP_PATTERN =
  /\[(?:Sources?)\s+(\d+(?:\s*[,;]\s*(?:Sources?\s+)?\d+)*)\](?!\()/gi;

export const CITATION_HREF_PREFIX = "#virallens-citation-";

function mapOutsideCode(
  input: string,
  transform: (segment: string) => string
): string {
  const parts = input.split(CODE_SEGMENT_PATTERN);
  return parts
    .map((part, index) => (index % 2 === 1 ? part : transform(part)))
    .join("");
}

/**
 * Normalizes unnecessarily escaped Markdown punctuation (e.g. \*\*bold\*\*,
 * \[Source 1\]) returned by LLMs while leaving code blocks untouched.
 */
export function normalizeEscapedMarkdown(input: string): string {
  if (!input) {
    return "";
  }

  return mapOutsideCode(input, (segment) =>
    segment
      .replace(/\\([*_[\]#~])/g, "$1")
      .replace(/\\([*_[\]#~])/g, "$1")
  );
}

/**
 * Rewrites valid inline citation references such as [Source 1] or
 * [Source 1, Source 2] into internal #virallens-citation-N Markdown links
 * so react-markdown renders them inside paragraphs, lists, and tables.
 * Invalid or out-of-range references are left as non-clickable text.
 */
export function prepareMarkdownWithCitations(
  rawContent: string,
  sourcesCount: number
): string {
  const normalized = normalizeEscapedMarkdown(rawContent);

  return mapOutsideCode(normalized, (segment) =>
    segment.replace(CITATION_GROUP_PATTERN, (_fullMatch, groupBody: string) => {
      const numbers = groupBody.match(/\d+/g) ?? [];
      if (numbers.length === 0) {
        return _fullMatch;
      }

      return numbers
        .map((numStr) => {
          const sourceNumber = Number.parseInt(numStr, 10);
          if (
            Number.isInteger(sourceNumber) &&
            sourceNumber >= 1 &&
            sourceNumber <= sourcesCount
          ) {
            return `[Source ${sourceNumber}](${CITATION_HREF_PREFIX}${sourceNumber})`;
          }
          return `[Source ${numStr}]`;
        })
        .join(" ");
    })
  );
}

/**
 * Extracts a 0-based source index from an internal citation href.
 */
export function parseCitationHref(href: string | undefined): number | null {
  if (!href || !href.startsWith(CITATION_HREF_PREFIX)) {
    return null;
  }
  const numPart = href.slice(CITATION_HREF_PREFIX.length);
  if (!/^\d+$/.test(numPart)) {
    return null;
  }
  const oneBased = Number.parseInt(numPart, 10);
  return oneBased >= 1 ? oneBased - 1 : null;
}

/**
 * Validates external URLs so only http: and https: links are clickable.
 */
export function sanitizeExternalUrl(href: string | undefined): string | null {
  if (!href) {
    return null;
  }
  const trimmed = href.trim();
  if (!trimmed) {
    return null;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

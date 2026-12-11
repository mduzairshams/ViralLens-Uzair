"use client";

import * as React from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import type { CitationSource } from "@virallens/shared";
import {
  parseCitationHref,
  prepareMarkdownWithCitations,
  sanitizeExternalUrl,
} from "@/lib/markdown";

interface MarkdownMessageProps {
  content: string;
  sources: CitationSource[];
  onCitationClick: (source: CitationSource, sourceNumber: number) => void;
}

function formatPageLabel(pageStart: number, pageEnd: number): string {
  return pageStart === pageEnd
    ? `Page ${pageStart}`
    : `Pages ${pageStart}–${pageEnd}`;
}

export const MarkdownMessage = React.memo(function MarkdownMessage({
  content,
  sources,
  onCitationClick,
}: MarkdownMessageProps) {
  const preparedMarkdown = React.useMemo(
    () => prepareMarkdownWithCitations(content, sources.length),
    [content, sources.length]
  );

  const components = React.useMemo<Components>(
    () => ({
      h1: ({ children }) => (
        <h1 className="mb-2 mt-3 text-base font-semibold text-foreground first:mt-0">
          {children}
        </h1>
      ),
      h2: ({ children }) => (
        <h2 className="mb-2 mt-3 text-[15px] font-semibold text-foreground first:mt-0">
          {children}
        </h2>
      ),
      h3: ({ children }) => (
        <h3 className="mb-1.5 mt-2.5 text-sm font-semibold text-foreground first:mt-0">
          {children}
        </h3>
      ),
      p: ({ children }) => (
        <p className="mb-2.5 leading-relaxed last:mb-0">{children}</p>
      ),
      strong: ({ children }) => (
        <strong className="font-semibold text-foreground">{children}</strong>
      ),
      em: ({ children }) => <em className="italic">{children}</em>,
      ul: ({ children }) => (
        <ul className="mb-2.5 list-disc space-y-1 pl-5 last:mb-0">
          {children}
        </ul>
      ),
      ol: ({ children }) => (
        <ol className="mb-2.5 list-decimal space-y-1 pl-5 last:mb-0">
          {children}
        </ol>
      ),
      li: ({ children }) => <li className="leading-relaxed">{children}</li>,
      blockquote: ({ children }) => (
        <blockquote className="my-2.5 border-l-2 border-[#111111]/35 pl-3 text-muted-foreground italic">
          {children}
        </blockquote>
      ),
      code: ({ className, children }) => {
        const isBlock = Boolean(className);
        if (isBlock) {
          return (
            <code className="block overflow-x-auto rounded-lg border border-border bg-card p-3 font-mono text-xs text-foreground">
              {children}
            </code>
          );
        }
        return (
          <code className="rounded bg-secondary px-1.5 py-0.5 font-mono text-xs text-foreground">
            {children}
          </code>
        );
      },
      pre: ({ children }) => <pre className="my-2.5 last:mb-0">{children}</pre>,
      table: ({ children }) => (
        <div className="my-2.5 overflow-x-auto rounded-lg border border-border">
          <table className="w-full border-collapse text-left text-xs">
            {children}
          </table>
        </div>
      ),
      thead: ({ children }) => (
        <thead className="bg-secondary/60 text-foreground">{children}</thead>
      ),
      th: ({ children }) => (
        <th className="border-b border-border px-3 py-2 font-semibold">
          {children}
        </th>
      ),
      td: ({ children }) => (
        <td className="border-b border-border/60 px-3 py-2">{children}</td>
      ),
      a: ({ href, children }) => {
        const citationIndex = parseCitationHref(href);
        if (citationIndex !== null) {
          const source = sources[citationIndex];
          if (!source) {
            return (
              <span className="mx-0.5 inline-flex items-center rounded px-1 py-0.5 text-xs font-medium text-muted-foreground">
                {children}
              </span>
            );
          }

          const sourceNumber = citationIndex + 1;
          const pageLabel = formatPageLabel(source.pageStart, source.pageEnd);
          return (
            <button
              type="button"
              onClick={() => onCitationClick(source, sourceNumber)}
              title={`${source.filename} · ${pageLabel}`}
              aria-label={`Open Source ${sourceNumber}: ${source.filename}, ${pageLabel}`}
              className="mx-0.5 inline-flex items-center rounded border border-[#111111]/25 bg-background px-1.5 py-0.5 align-baseline text-[11px] font-medium text-[#111111] transition-colors hover:border-[#111111] hover:bg-[#111111] hover:text-white focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#111111] focus-visible:ring-offset-1"
            >
              [Source {sourceNumber}]
            </button>
          );
        }

        const safeUrl = sanitizeExternalUrl(href);
        if (!safeUrl) {
          return <span>{children}</span>;
        }

        return (
          <a
            href={safeUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-foreground underline underline-offset-2 hover:text-muted-foreground"
          >
            {children}
          </a>
        );
      },
    }),
    [onCitationClick, sources]
  );

  return (
    <div className="text-sm text-foreground break-words">
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
        {preparedMarkdown}
      </ReactMarkdown>
    </div>
  );
});

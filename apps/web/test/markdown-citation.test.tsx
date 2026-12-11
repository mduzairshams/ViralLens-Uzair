import assert from "node:assert/strict";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { CitationSource } from "@virallens/shared";
import { MarkdownMessage } from "../components/chat/markdown-message";
import {
  normalizeEscapedMarkdown,
  parseCitationHref,
  prepareMarkdownWithCitations,
  sanitizeExternalUrl,
} from "../lib/markdown";

const SAMPLE_SOURCES: CitationSource[] = [
  {
    chunkId: "chunk-1",
    documentId: "doc-1",
    filename: "resume.pdf",
    chunkIndex: 0,
    pageStart: 1,
    pageEnd: 1,
    excerpt: "Full Stack Developer working on web platforms.",
    similarity: 0.93,
  },
  {
    chunkId: "chunk-2",
    documentId: "doc-2",
    filename: "employment-letter.pdf",
    chunkIndex: 3,
    pageStart: 2,
    pageEnd: 3,
    excerpt: "Employed at Zelvora Technologies Pvt. Ltd, Hyderabad from February 2026.",
    similarity: 0.89,
  },
];

test("renders normal and escaped Markdown without literal backslashes or asterisks", () => {
  const html = renderToStaticMarkup(
    <MarkdownMessage
      content={
        "Working at **Acme Corp** and \\*\\*Zelvora Technologies Pvt. Ltd, Hyderabad\\*\\*."
      }
      sources={SAMPLE_SOURCES}
      onCitationClick={() => {}}
    />
  );

  assert.match(html, /<strong[^>]*>Acme Corp<\/strong>/);
  assert.match(
    html,
    /<strong[^>]*>Zelvora Technologies Pvt\. Ltd, Hyderabad<\/strong>/
  );
  assert.doesNotMatch(html, /\\\*\\\*/);
});

test("renders headings, lists, safe links, and GFM tables", () => {
  const markdown = [
    "# Summary",
    "",
    "- First point",
    "- Second point",
    "",
    "1. Step one",
    "2. Step two",
    "",
    "See [Docs](https://example.com/docs) for details.",
    "",
    "| Metric | Value |",
    "| --- | --- |",
    "| Growth | 24% |",
  ].join("\n");

  const html = renderToStaticMarkup(
    <MarkdownMessage
      content={markdown}
      sources={[]}
      onCitationClick={() => {}}
    />
  );

  assert.match(html, /<h1[^>]*>Summary<\/h1>/);
  assert.match(html, /<ul[^>]*>.*<li[^>]*>First point<\/li>/s);
  assert.match(html, /<ol[^>]*>.*<li[^>]*>Step one<\/li>/s);
  assert.match(
    html,
    /<a[^>]*href="https:\/\/example\.com\/docs"[^>]*rel="noopener noreferrer"[^>]*>Docs<\/a>/
  );
  assert.match(html, /<table[^>]*>.*<th[^>]*>Metric<\/th>.*<td[^>]*>24%<\/td>/);
});

test("renders single, multiple, and repeated inline citations as clickable buttons", () => {
  const content =
    "Role summary [Source 1]. Joined company [Source 1, Source 2]. Confirmed again [Source 2].";

  const html = renderToStaticMarkup(
    <MarkdownMessage
      content={content}
      sources={SAMPLE_SOURCES}
      onCitationClick={() => {}}
    />
  );

  const source1Buttons = html.match(/aria-label="Open Source 1: resume\.pdf, Page 1"/g) ?? [];
  const source2Buttons =
    html.match(/aria-label="Open Source 2: employment-letter\.pdf, Pages 2–3"/g) ?? [];

  assert.equal(source1Buttons.length, 2);
  assert.equal(source2Buttons.length, 2);
  assert.match(html, />\[Source 1\]<\/button>/);
  assert.match(html, />\[Source 2\]<\/button>/);
});

test("handles invalid citation references and missing source metadata safely", () => {
  const htmlWithOutOfRange = renderToStaticMarkup(
    <MarkdownMessage
      content="Claim [Source 1] and invalid [Source 99]."
      sources={SAMPLE_SOURCES}
      onCitationClick={() => {}}
    />
  );

  assert.match(htmlWithOutOfRange, /aria-label="Open Source 1:/);
  assert.doesNotMatch(htmlWithOutOfRange, /Open Source 99/);
  assert.match(htmlWithOutOfRange, /\[Source 99\]/);

  const htmlNoSources = renderToStaticMarkup(
    <MarkdownMessage
      content="No sources available [Source 1]."
      sources={[]}
      onCitationClick={() => {}}
    />
  );
  assert.doesNotMatch(htmlNoSources, /<button/);
  assert.match(htmlNoSources, /\[Source 1\]/);
});

test("neutralizes malicious HTML, script tags, and javascript: links", () => {
  const html = renderToStaticMarkup(
    <MarkdownMessage
      content={
        'Hello <script>alert("xss")</script> and [click me](javascript:alert(1))'
      }
      sources={[]}
      onCitationClick={() => {}}
    />
  );

  assert.doesNotMatch(html, /<script/);
  assert.doesNotMatch(html, /href="javascript:/);
});

test("markdown helpers preserve code blocks and validate URLs", () => {
  const codeSample = "Use `\\*\\*literal\\*\\*` and `[Source 1]` in code.";
  assert.equal(normalizeEscapedMarkdown(codeSample), codeSample);
  assert.equal(prepareMarkdownWithCitations(codeSample, 2), codeSample);

  assert.equal(parseCitationHref("#virallens-citation-1"), 0);
  assert.equal(parseCitationHref("#virallens-citation-0"), null);
  assert.equal(parseCitationHref("https://example.com"), null);

  assert.equal(sanitizeExternalUrl("https://example.com/a"), "https://example.com/a");
  assert.equal(sanitizeExternalUrl("javascript:alert(1)"), null);
  assert.equal(sanitizeExternalUrl("data:text/html,hi"), null);
});

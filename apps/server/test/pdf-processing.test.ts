import assert from "node:assert/strict";
import test from "node:test";
import { chunkPdfPages } from "../src/services/documentChunking.service";
import {
  openPdfPageReader,
  PdfExtractionError,
  type ExtractedPdfPage,
} from "../src/services/pdfExtraction.service";
import { createPdfFixture } from "./helpers/pdf-fixture";

async function* pages(
  values: ExtractedPdfPage[]
): AsyncGenerator<ExtractedPdfPage> {
  for (const page of values) {
    yield page;
  }
}

async function collectPages(
  reader: Awaited<ReturnType<typeof openPdfPageReader>>
): Promise<ExtractedPdfPage[]> {
  const extracted: ExtractedPdfPage[] = [];
  for await (const page of reader.pages) {
    extracted.push(page);
  }
  return extracted;
}

test("extracts text in page order from a multi-page PDF", async () => {
  const reader = await openPdfPageReader(
    createPdfFixture([
      [{ text: "First page text.", x: 50, y: 740 }],
      [{ text: "Second page text.", x: 50, y: 740 }],
    ])
  );
  try {
    const extracted = await collectPages(reader);

    assert.equal(reader.pageCount, 2);
    assert.deepEqual(
      extracted.map(({ pageNumber, pageCount }) => [pageNumber, pageCount]),
      [
        [1, 2],
        [2, 2],
      ]
    );
    assert.match(extracted[0].text, /First page text/);
    assert.match(extracted[1].text, /Second page text/);
  } finally {
    await reader.close();
  }
});

test("preserves positioned table columns as tab-separated cells", async () => {
  const reader = await openPdfPageReader(
    createPdfFixture([
      [
        { text: "Account", x: 50, y: 740 },
        { text: "Balance", x: 220, y: 740 },
        { text: "Revenue", x: 50, y: 720 },
        { text: "$125", x: 220, y: 720 },
      ],
    ])
  );
  try {
    const [page] = await collectPages(reader);
    assert.match(page.text, /Account\tBalance/);
    assert.match(page.text, /Revenue\t\$125/);
  } finally {
    await reader.close();
  }
});

test("identifies pages with no selectable text and rejects malformed PDFs", async () => {
  const reader = await openPdfPageReader(createPdfFixture([[]]));
  try {
    const [page] = await collectPages(reader);
    assert.equal(page.text, "");
  } finally {
    await reader.close();
  }

  await assert.rejects(
    openPdfPageReader(Buffer.from("not a PDF")),
    (error: unknown) =>
      error instanceof PdfExtractionError && error.code === "PDF_INVALID"
  );
});

test("chunks long text without exceeding configured size and preserves overlap", async () => {
  const source =
    "Alpha sentence ends here. Beta sentence ends here. Gamma sentence ends here. Delta sentence ends here.";
  const chunks = [];
  for await (const chunk of chunkPdfPages(
    pages([{ pageNumber: 1, pageCount: 1, text: source }]),
    { chunkSize: 45, overlap: 12 }
  )) {
    chunks.push(chunk);
  }

  assert.ok(chunks.length > 1);
  assert.ok(chunks.every((chunk) => chunk.content.length <= 45));
  assert.ok(chunks.every((chunk) => chunk.content.trim().length > 0));
  assert.equal(chunks[0].chunkIndex, 0);
  const overlap = chunks[1].content.split("\n\n")[0];
  assert.ok(overlap.length > 5);
  assert.ok(chunks[0].content.endsWith(overlap));
  assert.equal(chunks[0].pageStart, 1);
  assert.equal(chunks[0].pageEnd, 1);
});

test("preserves page references when a chunk crosses a page boundary", async () => {
  const chunks = [];
  for await (const chunk of chunkPdfPages(
    pages([
      { pageNumber: 1, pageCount: 2, text: "First page paragraph." },
      { pageNumber: 2, pageCount: 2, text: "Second page paragraph." },
    ]),
    { chunkSize: 100, overlap: 10 }
  )) {
    chunks.push(chunk);
  }

  assert.equal(chunks.length, 1);
  assert.equal(chunks[0].pageStart, 1);
  assert.equal(chunks[0].pageEnd, 2);
});

test("splits unusually long lines while keeping chunk text non-empty", async () => {
  const chunks = [];
  for await (const chunk of chunkPdfPages(
    pages([
      {
        pageNumber: 4,
        pageCount: 4,
        text: "word ".repeat(1200),
      },
    ]),
    { chunkSize: 100, overlap: 20 }
  )) {
    chunks.push(chunk);
  }

  assert.ok(chunks.length > 10);
  assert.ok(chunks.every((chunk) => chunk.content.length <= 100));
  assert.ok(chunks.every((chunk) => chunk.content.trim().length > 0));
  assert.ok(chunks.every((chunk) => chunk.pageStart === 4 && chunk.pageEnd === 4));
});

import assert from "node:assert/strict";
import test from "node:test";
import type { SemanticSearchResultItem } from "@virallens/shared";
import {
  VIRALLENS_SYSTEM_INSTRUCTION,
  generateGroundedAnswer,
  type GenerateContentClient,
} from "../src/services/geminiGeneration.service";
import { buildRagContext } from "../src/services/ragContext.service";
import { AppError } from "../src/utils/AppError";

function makeChunk(
  overrides: Partial<SemanticSearchResultItem> = {}
): SemanticSearchResultItem {
  return {
    chunkId: "chunk-1",
    documentId: "11111111-1111-4111-8111-111111111111",
    filename: "annual-report.pdf",
    chunkIndex: 0,
    content: "Revenue increased by 24% to $12.4M in Q4.",
    pageStart: 2,
    pageEnd: 3,
    similarity: 0.92,
    ...overrides,
  };
}

test("buildRagContext deduplicates chunks, preserves multiple sources, and enforces token budget", () => {
  const chunkA = makeChunk({
    chunkId: "chunk-a",
    filename: "report-a.pdf",
    pageStart: 1,
    pageEnd: 1,
    content: "A".repeat(300),
  });
  const chunkADup = makeChunk({
    chunkId: "chunk-a",
    filename: "report-a.pdf",
    content: "Duplicate should be skipped",
  });
  const chunkB = makeChunk({
    chunkId: "chunk-b",
    documentId: "22222222-2222-4222-8222-222222222222",
    filename: "report-b.pdf",
    pageStart: 5,
    pageEnd: 6,
    content: "B".repeat(300),
  });
  const chunkOverflow = makeChunk({
    chunkId: "chunk-c",
    filename: "report-c.pdf",
    content: "C".repeat(500),
  });

  const built = buildRagContext([chunkA, chunkADup, chunkB, chunkOverflow], 760);

  assert.equal(built.sources.length, 2);
  assert.equal(built.sources[0].chunkId, "chunk-a");
  assert.equal(built.sources[0].filename, "report-a.pdf");
  assert.equal(built.sources[1].chunkId, "chunk-b");
  assert.equal(built.sources[1].pageStart, 5);
  assert.equal(built.sources[1].pageEnd, 6);
  assert.match(built.contextText, /\[Source 1\] Document: report-a\.pdf/);
  assert.match(built.contextText, /\[Source 2\] Document: report-b\.pdf/);
  assert.doesNotMatch(built.contextText, /report-c\.pdf/);
});

test("generateGroundedAnswer passes strict grounding instructions and conversation history", async () => {
  let capturedParams: {
    model: string;
    contents: string;
    systemInstruction?: string;
  } | null = null;

  const mockClient: GenerateContentClient = {
    models: {
      generateContent: async (params) => {
        capturedParams = {
          model: params.model,
          contents: params.contents,
          systemInstruction: params.config?.systemInstruction,
        };
        return {
          text: "Revenue grew by 24% [Source 1]. Note: Report B states 18% [Source 2].",
        };
      },
    },
  };

  const answer = await generateGroundedAnswer(
    {
      question: "What were the limitations?",
      contextText: "[Source 1] Document: report.pdf | Page 4\nSample size was 40.",
      history: [
        { role: "user", content: "Summarize the findings." },
        { role: "assistant", content: "The study found positive results." },
      ],
    },
    { client: mockClient, model: "gemini-3.5-flash-lite" }
  );

  assert.match(answer, /24%/);
  assert.ok(capturedParams);
  assert.equal(capturedParams!.systemInstruction, VIRALLENS_SYSTEM_INSTRUCTION);
  assert.match(capturedParams!.contents, /CONVERSATION HISTORY/);
  assert.match(capturedParams!.contents, /Summarize the findings\./);
  assert.match(capturedParams!.contents, /RETRIEVED DOCUMENT CONTEXT/);
  assert.match(capturedParams!.contents, /What were the limitations\?/);
});

test("generateGroundedAnswer retries transient 429/503 errors and fails fast on 401", async () => {
  let attempts = 0;
  const delays: number[] = [];
  const retryClient: GenerateContentClient = {
    models: {
      generateContent: async () => {
        attempts += 1;
        if (attempts === 1) {
          throw Object.assign(new Error("429 RESOURCE_EXHAUSTED"), { status: 429 });
        }
        return { text: "Grounded answer after retry." };
      },
    },
  };

  const answer = await generateGroundedAnswer(
    { question: "Test?", contextText: "[Source 1] Context" },
    {
      client: retryClient,
      maxRetries: 2,
      baseDelayMs: 5,
      sleep: async (ms) => {
        delays.push(ms);
      },
    }
  );
  assert.equal(answer, "Grounded answer after retry.");
  assert.equal(attempts, 2);
  assert.equal(delays.length, 1);

  let authAttempts = 0;
  const authFailClient: GenerateContentClient = {
    models: {
      generateContent: async () => {
        authAttempts += 1;
        throw Object.assign(new Error("401 Unauthorized"), { status: 401 });
      },
    },
  };

  await assert.rejects(
    generateGroundedAnswer(
      { question: "Test?", contextText: "[Source 1] Context" },
      { client: authFailClient, maxRetries: 3, baseDelayMs: 1, sleep: async () => {} }
    ),
    (err: unknown) =>
      err instanceof AppError &&
      err.statusCode === 502 &&
      err.code === "GEMINI_GENERATION_FAILED"
  );
  assert.equal(authAttempts, 1);
});

import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Request, Response } from "express";
import {
  deleteConversationController,
  getConversationController,
  postChatController,
} from "../src/controllers/chat.controller";
import {
  NO_RELEVANT_CHUNKS_MESSAGE,
  deleteUserConversation,
  getUserConversationDetail,
  listUserConversations,
  sendChatMessage,
} from "../src/services/chat.service";
import { AppError } from "../src/utils/AppError";

interface FakeConversation extends Record<string, unknown> {
  id: string;
  user_id: string;
  title: string;
  created_at: string;
  updated_at: string;
}

interface FakeMessage extends Record<string, unknown> {
  id: string;
  conversation_id: string;
  user_id: string;
  role: "user" | "assistant";
  content: string;
  sources: unknown[];
  created_at: string;
}

interface FakeDocument extends Record<string, unknown> {
  id: string;
  user_id: string;
  status: string;
}

class FakeChatSupabase {
  readonly conversations: FakeConversation[] = [];
  readonly messages: FakeMessage[] = [];
  readonly documents: FakeDocument[] = [];
  private seq = 0;

  asClient(): SupabaseClient {
    return this as unknown as SupabaseClient;
  }

  from(table: string) {
    const client = this;
    let operation: "select" | "insert" | "update" | "delete" = "select";
    let insertPayload: Record<string, unknown> | null = null;
    let updatePayload: Record<string, unknown> | null = null;
    const eqFilters = new Map<string, unknown>();
    let orderCol: string | null = null;
    let orderAsc = true;
    let limitCount: number | null = null;

    const getTableRows = (): Array<Record<string, unknown>> => {
      if (table === "conversations") return client.conversations;
      if (table === "messages") return client.messages;
      return client.documents;
    };

    const execute = () => {
      const rows = getTableRows();

      if (operation === "insert" && insertPayload) {
        client.seq += 1;
        const now = new Date(Date.now() + client.seq * 1000).toISOString();
        const created: Record<string, unknown> = {
          id: randomUUID(),
          created_at: now,
          updated_at: now,
          ...insertPayload,
        };
        rows.push(created);
        return { data: [created], error: null };
      }

      let matched = rows.filter((row) => {
        for (const [col, val] of eqFilters) {
          if (row[col] !== val) return false;
        }
        return true;
      });

      if (operation === "update" && updatePayload) {
        for (const row of matched) {
          Object.assign(row, updatePayload);
        }
      } else if (operation === "delete") {
        const toDelete = new Set(matched);
        if (table === "conversations") {
          const convIds = new Set(matched.map((r) => r.id));
          for (let i = client.messages.length - 1; i >= 0; i -= 1) {
            if (convIds.has(client.messages[i].conversation_id)) {
              client.messages.splice(i, 1);
            }
          }
        }
        for (let i = rows.length - 1; i >= 0; i -= 1) {
          if (toDelete.has(rows[i])) {
            rows.splice(i, 1);
          }
        }
      }

      if (orderCol) {
        matched = [...matched].sort((a, b) => {
          const left = String(a[orderCol!] ?? "");
          const right = String(b[orderCol!] ?? "");
          return orderAsc ? left.localeCompare(right) : right.localeCompare(left);
        });
      }

      if (limitCount !== null) {
        matched = matched.slice(0, limitCount);
      }

      return { data: matched, error: null };
    };

    const query = {
      select: () => query,
      insert: (payload: Record<string, unknown>) => {
        operation = "insert";
        insertPayload = payload;
        return query;
      },
      update: (payload: Record<string, unknown>) => {
        operation = "update";
        updatePayload = payload;
        return query;
      },
      delete: () => {
        operation = "delete";
        return query;
      },
      eq: (col: string, val: unknown) => {
        eqFilters.set(col, val);
        return query;
      },
      order: (col: string, opts?: { ascending?: boolean }) => {
        orderCol = col;
        orderAsc = opts?.ascending ?? true;
        return query;
      },
      limit: (count: number) => {
        limitCount = count;
        return query;
      },
      single: async () => {
        const res = execute();
        return { data: res.data[0] ?? null, error: null };
      },
      maybeSingle: async () => {
        const res = execute();
        return { data: res.data[0] ?? null, error: null };
      },
      then: (
        onfulfilled?: (val: { data: unknown[]; error: null }) => unknown,
        onrejected?: (err: unknown) => unknown
      ) => Promise.resolve(execute()).then(onfulfilled, onrejected),
    };

    return query;
  }
}

test("creates conversation, persists messages with citations, and supports follow-up questions", async () => {
  const fakeDb = new FakeChatSupabase();
  let capturedQuery = "";
  let capturedHistoryCount = 0;

  const firstTurn = await sendChatMessage(
    { userId: "user-1", message: "Summarize the findings in this report." },
    {
      supabase: fakeDb.asClient(),
      searchDocuments: async (input) => {
        capturedQuery = input.query;
        return {
          query: input.query,
          total: 1,
          results: [
            {
              chunkId: "chunk-1",
              documentId: "doc-1",
              filename: "findings.pdf",
              chunkIndex: 0,
              content: "Finding 1: Latency dropped by 42%.",
              pageStart: 2,
              pageEnd: 2,
              similarity: 0.94,
            },
          ],
        };
      },
      generateAnswer: async (input) => {
        capturedHistoryCount = input.history?.length ?? 0;
        return "Latency dropped by 42% [Source 1].";
      },
    }
  );

  assert.equal(capturedHistoryCount, 0);
  assert.equal(fakeDb.conversations.length, 1);
  assert.equal(fakeDb.messages.length, 2);
  assert.equal(firstTurn.sources.length, 1);
  assert.equal(firstTurn.assistantMessage.sources[0].filename, "findings.pdf");

  const secondTurn = await sendChatMessage(
    {
      userId: "user-1",
      conversationId: firstTurn.conversation.id,
      message: "What were the limitations?",
    },
    {
      supabase: fakeDb.asClient(),
      searchDocuments: async (input) => {
        capturedQuery = input.query;
        return {
          query: input.query,
          total: 1,
          results: [
            {
              chunkId: "chunk-2",
              documentId: "doc-1",
              filename: "findings.pdf",
              chunkIndex: 4,
              content: "Limitation: Only tested on English PDFs.",
              pageStart: 7,
              pageEnd: 7,
              similarity: 0.88,
            },
          ],
        };
      },
      generateAnswer: async (input) => {
        capturedHistoryCount = input.history?.length ?? 0;
        return "The evaluation only covered English PDFs [Source 1].";
      },
    }
  );

  assert.equal(secondTurn.conversation.id, firstTurn.conversation.id);
  assert.equal(capturedHistoryCount, 2);
  assert.match(capturedQuery, /Summarize the findings/);
  assert.match(capturedQuery, /What were the limitations/);
  assert.equal(fakeDb.messages.length, 4);
});

test("handles empty retrieval without calling Gemini", async () => {
  const fakeDb = new FakeChatSupabase();
  let geminiCalled = false;

  const result = await sendChatMessage(
    { userId: "user-1", message: "What is the secret recipe?" },
    {
      supabase: fakeDb.asClient(),
      searchDocuments: async (input) => ({
        query: input.query,
        results: [],
        total: 0,
      }),
      generateAnswer: async () => {
        geminiCalled = true;
        return "Should not be called";
      },
    }
  );

  assert.equal(geminiCalled, false);
  assert.equal(result.assistantMessage.content, NO_RELEVANT_CHUNKS_MESSAGE);
  assert.deepEqual(result.sources, []);
});

test("does not persist partial conversation records when Gemini fails", async () => {
  const fakeDb = new FakeChatSupabase();

  await assert.rejects(
    sendChatMessage(
      { userId: "user-1", message: "Trigger failure" },
      {
        supabase: fakeDb.asClient(),
        searchDocuments: async (input) => ({
          query: input.query,
          total: 1,
          results: [
            {
              chunkId: "chunk-1",
              documentId: "doc-1",
              filename: "report.pdf",
              chunkIndex: 0,
              content: "Some content",
              pageStart: 1,
              pageEnd: 1,
              similarity: 0.85,
            },
          ],
        }),
        generateAnswer: async () => {
          throw new AppError("Gemini rate limit", 429, "GEMINI_RATE_LIMITED");
        },
      }
    ),
    (err: unknown) => err instanceof AppError && err.statusCode === 429
  );

  assert.equal(fakeDb.conversations.length, 0);
  assert.equal(fakeDb.messages.length, 0);
});

test("enforces document-specific readiness, cross-user ownership, and conversation deletion", async () => {
  const fakeDb = new FakeChatSupabase();
  fakeDb.documents.push(
    { id: "doc-ready", user_id: "user-1", status: "ready" },
    { id: "doc-pending", user_id: "user-1", status: "uploaded" },
    { id: "doc-other", user_id: "user-2", status: "ready" }
  );

  // Unready document -> 409
  await assert.rejects(
    sendChatMessage(
      { userId: "user-1", message: "Hello", documentId: "doc-pending" },
      { supabase: fakeDb.asClient() }
    ),
    (err: unknown) =>
      err instanceof AppError &&
      err.statusCode === 409 &&
      err.code === "DOCUMENT_NOT_READY"
  );

  // Another user's document -> 404
  await assert.rejects(
    sendChatMessage(
      { userId: "user-1", message: "Hello", documentId: "doc-other" },
      { supabase: fakeDb.asClient() }
    ),
    (err: unknown) =>
      err instanceof AppError &&
      err.statusCode === 404 &&
      err.code === "DOCUMENT_NOT_FOUND"
  );

  // Owned ready document -> succeeds
  let scopedDocId: string | undefined;
  const created = await sendChatMessage(
    { userId: "user-1", message: "Check doc", documentId: "doc-ready" },
    {
      supabase: fakeDb.asClient(),
      searchDocuments: async (input) => {
        scopedDocId = input.documentId;
        return { query: input.query, results: [], total: 0 };
      },
    }
  );
  assert.equal(scopedDocId, "doc-ready");

  // Cross-user conversation read/write/delete -> 404
  await assert.rejects(
    getUserConversationDetail("user-2", created.conversation.id, fakeDb.asClient()),
    (err: unknown) => err instanceof AppError && err.statusCode === 404
  );
  await assert.rejects(
    deleteUserConversation("user-2", created.conversation.id, fakeDb.asClient()),
    (err: unknown) => err instanceof AppError && err.statusCode === 404
  );
  await assert.rejects(
    sendChatMessage(
      {
        userId: "user-2",
        conversationId: created.conversation.id,
        message: "Hijack",
      },
      { supabase: fakeDb.asClient() }
    ),
    (err: unknown) => err instanceof AppError && err.statusCode === 404
  );

  // Owner lists and deletes conversation -> cascades messages
  const list = await listUserConversations("user-1", fakeDb.asClient());
  assert.equal(list.length, 1);
  await deleteUserConversation("user-1", created.conversation.id, fakeDb.asClient());
  assert.equal(fakeDb.conversations.length, 0);
  assert.equal(fakeDb.messages.length, 0);
});

test("validates invalid chat and conversation requests in controllers", async () => {
  const runPost = async (
    body: unknown,
    user: { id: string; email: string } | null = {
      id: "user-1",
      email: "user@example.com",
    }
  ) => {
    let errCaptured: unknown = null;
    const req = { body, user: user ?? undefined } as unknown as Request;
    const res = { status: () => res, json: () => res } as unknown as Response;
    await postChatController(req, res, (e?: unknown) => {
      errCaptured = e ?? null;
    });
    return errCaptured;
  };

  assert.ok((await runPost({ message: "hi" }, null)) instanceof AppError);
  assert.ok((await runPost({ message: "   " })) instanceof AppError);
  assert.ok((await runPost({ message: "a".repeat(4001) })) instanceof AppError);
  assert.ok(
    (await runPost({ message: "hi", conversationId: "bad-id" })) instanceof
      AppError
  );
  assert.ok(
    (await runPost({ message: "hi", documentId: "bad-doc-id" })) instanceof
      AppError
  );

  let getErr: unknown = null;
  await getConversationController(
    {
      params: { id: "not-a-uuid" },
      user: { id: "user-1", email: "user@example.com" },
    } as unknown as Request,
    { status: () => ({}), json: () => ({}) } as unknown as Response,
    (e?: unknown) => {
      getErr = e ?? null;
    }
  );
  assert.ok(getErr instanceof AppError && getErr.statusCode === 404);

  let delErr: unknown = null;
  await deleteConversationController(
    {
      params: { id: "not-a-uuid" },
      user: { id: "user-1", email: "user@example.com" },
    } as unknown as Request,
    { status: () => ({}), json: () => ({}) } as unknown as Response,
    (e?: unknown) => {
      delErr = e ?? null;
    }
  );
  assert.ok(delErr instanceof AppError && delErr.statusCode === 404);
});

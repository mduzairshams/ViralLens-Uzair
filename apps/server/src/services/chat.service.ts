import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  ChatMessage,
  ChatMessageRole,
  CitationSource,
  ConversationSummary,
} from "@virallens/shared";
import { env } from "../config/env";
import { getSupabaseAdmin } from "../config/supabase";
import { AppError } from "../utils/AppError";
import {
  generateGroundedAnswer,
  type ConversationHistoryTurn,
  type GeminiGenerationInput,
  type GeminiGenerationOptions,
} from "./geminiGeneration.service";
import { buildRagContext } from "./ragContext.service";
import {
  searchUserDocuments,
  type SemanticSearchInput,
  type SemanticSearchOptions,
} from "./semanticSearch.service";

export const MAX_CHAT_MESSAGE_LENGTH = 4000;
export const NO_RELEVANT_CHUNKS_MESSAGE =
  "I could not find enough relevant information in your uploaded documents to answer that question. Try rephrasing your question or selecting a different document.";

interface ConversationRow {
  id: string;
  user_id: string;
  title: string;
  created_at: string;
  updated_at: string;
}

interface MessageRow {
  id: string;
  conversation_id: string;
  user_id: string;
  role: ChatMessageRole;
  content: string;
  sources: CitationSource[] | null;
  created_at: string;
}

export interface SendChatMessageInput {
  userId: string;
  message: string;
  conversationId?: string;
  documentId?: string;
}

export interface ChatServiceOptions {
  supabase?: SupabaseClient;
  searchDocuments?: (
    input: SemanticSearchInput,
    options?: SemanticSearchOptions
  ) => ReturnType<typeof searchUserDocuments>;
  generateAnswer?: (
    input: GeminiGenerationInput,
    options?: GeminiGenerationOptions
  ) => Promise<string>;
  retrievalLimit?: number;
  maxContextChars?: number;
  historyWindow?: number;
}

function mapConversation(row: ConversationRow): ConversationSummary {
  return {
    id: row.id,
    title: row.title,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapMessage(row: MessageRow): ChatMessage {
  return {
    id: row.id,
    conversationId: row.conversation_id,
    role: row.role,
    content: row.content,
    sources: Array.isArray(row.sources) ? row.sources : [],
    createdAt: row.created_at,
  };
}

function deriveConversationTitle(message: string): string {
  const singleLine = message.replace(/\s+/g, " ").trim();
  if (singleLine.length <= 60) {
    return singleLine;
  }
  return `${singleLine.slice(0, 57).trimEnd()}...`;
}

export function buildFollowUpRetrievalQuery(
  currentMessage: string,
  history: ConversationHistoryTurn[]
): string {
  const trimmed = currentMessage.trim();
  if (history.length === 0 || trimmed.length >= 160) {
    return trimmed;
  }

  const lastUserTurn = [...history]
    .reverse()
    .find((turn) => turn.role === "user");
  if (!lastUserTurn) {
    return trimmed;
  }

  const combined = `${lastUserTurn.content.trim()} ${trimmed}`;
  return combined.length <= 1500 ? combined : trimmed;
}

export async function listUserConversations(
  userId: string,
  supabase: SupabaseClient = getSupabaseAdmin()
): Promise<ConversationSummary[]> {
  const { data, error } = await supabase
    .from("conversations")
    .select("id, user_id, title, created_at, updated_at")
    .eq("user_id", userId)
    .order("updated_at", { ascending: false });

  if (error || !data) {
    throw new AppError(
      "Conversations could not be loaded.",
      500,
      "CONVERSATION_LIST_FAILED"
    );
  }

  return (data as ConversationRow[]).map(mapConversation);
}

export async function getUserConversationDetail(
  userId: string,
  conversationId: string,
  supabase: SupabaseClient = getSupabaseAdmin()
): Promise<{ conversation: ConversationSummary; messages: ChatMessage[] }> {
  const { data: conversation, error: convError } = await supabase
    .from("conversations")
    .select("id, user_id, title, created_at, updated_at")
    .eq("id", conversationId)
    .eq("user_id", userId)
    .maybeSingle<ConversationRow>();

  if (convError) {
    throw new AppError(
      "The conversation could not be loaded.",
      500,
      "CONVERSATION_FETCH_FAILED"
    );
  }

  if (!conversation) {
    throw new AppError(
      "Conversation not found",
      404,
      "CONVERSATION_NOT_FOUND"
    );
  }

  const { data: messages, error: msgError } = await supabase
    .from("messages")
    .select("id, conversation_id, user_id, role, content, sources, created_at")
    .eq("conversation_id", conversationId)
    .eq("user_id", userId)
    .order("created_at", { ascending: true });

  if (msgError || !messages) {
    throw new AppError(
      "Conversation messages could not be loaded.",
      500,
      "MESSAGES_FETCH_FAILED"
    );
  }

  return {
    conversation: mapConversation(conversation),
    messages: (messages as MessageRow[]).map(mapMessage),
  };
}

export async function deleteUserConversation(
  userId: string,
  conversationId: string,
  supabase: SupabaseClient = getSupabaseAdmin()
): Promise<void> {
  const { data: existing, error: lookupError } = await supabase
    .from("conversations")
    .select("id")
    .eq("id", conversationId)
    .eq("user_id", userId)
    .maybeSingle<{ id: string }>();

  if (lookupError) {
    throw new AppError(
      "The conversation could not be deleted.",
      500,
      "CONVERSATION_DELETE_FAILED"
    );
  }

  if (!existing) {
    throw new AppError(
      "Conversation not found",
      404,
      "CONVERSATION_NOT_FOUND"
    );
  }

  const { error: deleteError } = await supabase
    .from("conversations")
    .delete()
    .eq("id", conversationId)
    .eq("user_id", userId);

  if (deleteError) {
    throw new AppError(
      "The conversation could not be deleted.",
      500,
      "CONVERSATION_DELETE_FAILED"
    );
  }
}

export async function sendChatMessage(
  input: SendChatMessageInput,
  options: ChatServiceOptions = {}
): Promise<{
  conversation: ConversationSummary;
  userMessage: ChatMessage;
  assistantMessage: ChatMessage;
  sources: CitationSource[];
}> {
  const supabase = options.supabase ?? getSupabaseAdmin();
  const searchDocumentsFn = options.searchDocuments ?? searchUserDocuments;
  const generateAnswerFn = options.generateAnswer ?? generateGroundedAnswer;
  const retrievalLimit = options.retrievalLimit ?? env.ragRetrievalLimit;
  const maxContextChars = options.maxContextChars ?? env.ragMaxContextChars;
  const historyWindow = options.historyWindow ?? env.ragHistoryWindow;

  const trimmedMessage = input.message.trim();
  if (!trimmedMessage) {
    throw new AppError("Message cannot be empty.", 400, "INVALID_CHAT_MESSAGE");
  }
  if (trimmedMessage.length > MAX_CHAT_MESSAGE_LENGTH) {
    throw new AppError(
      `Message must be at most ${MAX_CHAT_MESSAGE_LENGTH} characters.`,
      400,
      "INVALID_CHAT_MESSAGE"
    );
  }

  let existingConversation: ConversationRow | null = null;
  let history: ConversationHistoryTurn[] = [];

  if (input.conversationId) {
    const { data: conv, error: convError } = await supabase
      .from("conversations")
      .select("id, user_id, title, created_at, updated_at")
      .eq("id", input.conversationId)
      .eq("user_id", input.userId)
      .maybeSingle<ConversationRow>();

    if (convError) {
      throw new AppError(
        "Could not verify conversation access.",
        500,
        "CONVERSATION_FETCH_FAILED"
      );
    }
    if (!conv) {
      throw new AppError(
        "Conversation not found",
        404,
        "CONVERSATION_NOT_FOUND"
      );
    }
    existingConversation = conv;

    const { data: recentMessages, error: historyError } = await supabase
      .from("messages")
      .select("id, conversation_id, user_id, role, content, sources, created_at")
      .eq("conversation_id", conv.id)
      .eq("user_id", input.userId)
      .order("created_at", { ascending: false })
      .limit(historyWindow);

    if (historyError) {
      throw new AppError(
        "Could not load conversation history.",
        500,
        "MESSAGES_FETCH_FAILED"
      );
    }

    history = ((recentMessages ?? []) as MessageRow[])
      .reverse()
      .map((msg) => ({
        role: msg.role,
        content: msg.content,
      }));
  }

  if (input.documentId) {
    const { data: doc, error: docError } = await supabase
      .from("documents")
      .select("id, status")
      .eq("id", input.documentId)
      .eq("user_id", input.userId)
      .maybeSingle<{ id: string; status: string }>();

    if (docError) {
      throw new AppError(
        "Could not verify document access.",
        500,
        "DOCUMENT_FETCH_FAILED"
      );
    }
    if (!doc) {
      throw new AppError("Document not found", 404, "DOCUMENT_NOT_FOUND");
    }
    if (doc.status !== "ready" && doc.status !== "processed") {
      throw new AppError(
        "This document is not ready for chat retrieval yet.",
        409,
        "DOCUMENT_NOT_READY"
      );
    }
  }

  const retrievalQuery = buildFollowUpRetrievalQuery(trimmedMessage, history);
  const searchResult = await searchDocumentsFn(
    {
      userId: input.userId,
      query: retrievalQuery,
      documentId: input.documentId,
      limit: retrievalLimit,
    },
    { supabase }
  );

  let assistantContent: string;
  let sources: CitationSource[] = [];

  if (searchResult.results.length === 0) {
    assistantContent = NO_RELEVANT_CHUNKS_MESSAGE;
  } else {
    const built = buildRagContext(searchResult.results, maxContextChars);
    sources = built.sources;
    assistantContent = await generateAnswerFn({
      question: trimmedMessage,
      contextText: built.contextText,
      history,
    });
  }

  // Persist conversation and messages only after retrieval and generation succeed,
  // so failed Gemini calls never leave misleading partial conversation records.
  let activeConversation = existingConversation;
  if (!activeConversation) {
    const { data: createdConv, error: createConvError } = await supabase
      .from("conversations")
      .insert({
        user_id: input.userId,
        title: deriveConversationTitle(trimmedMessage),
      })
      .select("id, user_id, title, created_at, updated_at")
      .single<ConversationRow>();

    if (createConvError || !createdConv) {
      throw new AppError(
        "Conversation could not be saved.",
        500,
        "CONVERSATION_CREATE_FAILED"
      );
    }
    activeConversation = createdConv;
  } else {
    const { data: touchedConv, error: touchError } = await supabase
      .from("conversations")
      .update({ updated_at: new Date().toISOString() })
      .eq("id", activeConversation.id)
      .eq("user_id", input.userId)
      .select("id, user_id, title, created_at, updated_at")
      .single<ConversationRow>();

    if (!touchError && touchedConv) {
      activeConversation = touchedConv;
    }
  }

  const { data: insertedUserMsg, error: userMsgError } = await supabase
    .from("messages")
    .insert({
      conversation_id: activeConversation.id,
      user_id: input.userId,
      role: "user",
      content: trimmedMessage,
      sources: [],
    })
    .select("id, conversation_id, user_id, role, content, sources, created_at")
    .single<MessageRow>();

  if (userMsgError || !insertedUserMsg) {
    throw new AppError(
      "Your message could not be saved.",
      500,
      "MESSAGE_SAVE_FAILED"
    );
  }

  const { data: insertedAssistantMsg, error: assistantMsgError } = await supabase
    .from("messages")
    .insert({
      conversation_id: activeConversation.id,
      user_id: input.userId,
      role: "assistant",
      content: assistantContent,
      sources,
    })
    .select("id, conversation_id, user_id, role, content, sources, created_at")
    .single<MessageRow>();

  if (assistantMsgError || !insertedAssistantMsg) {
    throw new AppError(
      "The assistant response could not be saved.",
      500,
      "MESSAGE_SAVE_FAILED"
    );
  }

  return {
    conversation: mapConversation(activeConversation),
    userMessage: mapMessage(insertedUserMsg),
    assistantMessage: mapMessage(insertedAssistantMsg),
    sources,
  };
}

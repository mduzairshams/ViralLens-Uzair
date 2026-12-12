"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertCircle,
  BookOpen,
  Check,
  Copy,
  FileText,
  History,
  Loader2,
  MessageSquare,
  MessageSquarePlus,
  Search,
  Send,
  Trash2,
  X,
} from "lucide-react";
import type {
  ChatMessage,
  CitationSource,
  ConversationSummary,
  DocumentChunk,
  DocumentMetadata,
} from "@virallens/shared";
import {
  ApiClientError,
  deleteConversation,
  fetchConversationDetail,
  fetchConversations,
  fetchDocumentChunks,
  fetchDocuments,
  sendChatMessage,
} from "@/lib/api";
import { GeometricLoader } from "@/components/brand/geometric-loader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyState } from "@/components/shared/empty-state";
import { MarkdownMessage } from "@/components/chat/markdown-message";
import { BRAND } from "@/lib/brand";
import { cn } from "@/lib/utils";

const SUGGESTED_QUESTIONS = [
  "Summarize the key findings across my documents.",
  "What dates, metrics, or milestones are documented?",
  "Are there any limitations or open risks mentioned?",
] as const;

function getErrorMessage(error: unknown): string {
  if (error instanceof ApiClientError) {
    return error.message;
  }
  return "Something went wrong. Please try again.";
}

function formatPageRange(pageStart: number, pageEnd: number): string {
  return pageStart === pageEnd
    ? `Page ${pageStart}`
    : `Pages ${pageStart}–${pageEnd}`;
}

function formatDateLabel(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
  }).format(date);
}

function isDocumentReady(document: DocumentMetadata): boolean {
  return document.status === "ready" || document.status === "processed";
}

export function ChatWorkspace() {
  const searchParams = useSearchParams();
  const initialConversationId = searchParams.get("conversationId");
  const initialPrompt = searchParams.get("prompt");

  const [conversations, setConversations] = React.useState<ConversationSummary[]>(
    []
  );
  const [activeConversationId, setActiveConversationId] = React.useState<
    string | null
  >(null);
  const [messages, setMessages] = React.useState<ChatMessage[]>([]);
  const [readyDocuments, setReadyDocuments] = React.useState<
    DocumentMetadata[]
  >([]);
  const [selectedDocumentId, setSelectedDocumentId] =
    React.useState<string>("");

  const [inputValue, setInputValue] = React.useState(initialPrompt ?? "");
  const [isInitialLoading, setIsInitialLoading] = React.useState(true);
  const [isLoadingMessages, setIsLoadingMessages] = React.useState(false);
  const [isSending, setIsSending] = React.useState(false);
  const [deletingId, setDeletingId] = React.useState<string | null>(null);
  const [historyOpen, setHistoryOpen] = React.useState(false);
  const [historySearch, setHistorySearch] = React.useState("");
  const [copiedMessageId, setCopiedMessageId] = React.useState<string | null>(
    null
  );
  const [copiedCitationKey, setCopiedCitationKey] = React.useState<
    string | null
  >(null);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  // Contextual collapsible source panel state (authenticated chunk viewer)
  const [activeCitation, setActiveCitation] =
    React.useState<CitationSource | null>(null);
  const [activeCitationNumber, setActiveCitationNumber] = React.useState<
    number | null
  >(null);
  const [previewChunks, setPreviewChunks] = React.useState<DocumentChunk[]>([]);
  const [isLoadingPreview, setIsLoadingPreview] = React.useState(false);
  const [previewError, setPreviewError] = React.useState<string | null>(null);

  const previewCacheRef = React.useRef<Map<string, DocumentChunk[]>>(new Map());
  const citedChunkRef = React.useRef<HTMLElement | null>(null);
  const latestAssistantRef = React.useRef<HTMLElement | null>(null);
  const messagesEndRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (isSending) {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
      return;
    }

    const lastMessage = messages[messages.length - 1];
    if (lastMessage?.role === "assistant" && latestAssistantRef.current) {
      latestAssistantRef.current.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }
  }, [messages, isSending]);

  const loadWorkspaceData = React.useCallback(async () => {
    setIsInitialLoading(true);
    try {
      const [convList, docResult] = await Promise.all([
        fetchConversations(),
        fetchDocuments(),
      ]);
      setConversations(convList);
      setReadyDocuments(docResult.documents.filter(isDocumentReady));
      setErrorMessage(null);

      if (
        initialConversationId &&
        convList.some((c) => c.id === initialConversationId)
      ) {
        setActiveConversationId(initialConversationId);
        const detail = await fetchConversationDetail(initialConversationId);
        setMessages(detail.messages);
      }
    } catch (error) {
      setErrorMessage(getErrorMessage(error));
    } finally {
      setIsInitialLoading(false);
    }
  }, [initialConversationId]);

  React.useEffect(() => {
    void loadWorkspaceData();
  }, [loadWorkspaceData]);

  const handleSelectConversation = async (conversationId: string) => {
    setActiveConversationId(conversationId);
    setHistoryOpen(false);
    setErrorMessage(null);
    setIsLoadingMessages(true);
    try {
      const detail = await fetchConversationDetail(conversationId);
      setMessages(detail.messages);
    } catch (error) {
      setErrorMessage(getErrorMessage(error));
    } finally {
      setIsLoadingMessages(false);
    }
  };

  const handleNewConversation = () => {
    setActiveConversationId(null);
    setMessages([]);
    setActiveCitation(null);
    setActiveCitationNumber(null);
    setErrorMessage(null);
    setHistoryOpen(false);
  };

  const handleDeleteConversation = async (
    event: React.MouseEvent,
    conversationId: string
  ) => {
    event.stopPropagation();
    setDeletingId(conversationId);
    setErrorMessage(null);
    try {
      await deleteConversation(conversationId);
      setConversations((prev) => prev.filter((c) => c.id !== conversationId));
      if (activeConversationId === conversationId) {
        setActiveConversationId(null);
        setMessages([]);
      }
    } catch (error) {
      setErrorMessage(getErrorMessage(error));
    } finally {
      setDeletingId(null);
    }
  };

  const handleOpenCitation = React.useCallback(
    async (citation: CitationSource, sourceNumber?: number) => {
      setActiveCitation(citation);
      setActiveCitationNumber(sourceNumber ?? null);
      setPreviewError(null);

      const pageOffset = Math.floor(citation.chunkIndex / 10) * 10;
      const cacheKey = `${citation.documentId}:${pageOffset}`;
      const cached = previewCacheRef.current.get(cacheKey);
      if (cached) {
        setPreviewChunks(cached);
        setIsLoadingPreview(false);
        return;
      }

      setIsLoadingPreview(true);
      try {
        const result = await fetchDocumentChunks(
          citation.documentId,
          10,
          pageOffset
        );
        previewCacheRef.current.set(cacheKey, result.chunks);
        setPreviewChunks(result.chunks);
      } catch (error) {
        setPreviewChunks([]);
        setPreviewError(getErrorMessage(error));
      } finally {
        setIsLoadingPreview(false);
      }
    },
    []
  );

  React.useEffect(() => {
    if (activeCitation && !isLoadingPreview && citedChunkRef.current) {
      citedChunkRef.current.scrollIntoView({
        block: "center",
        behavior: "smooth",
      });
    }
  }, [activeCitation, isLoadingPreview, previewChunks]);

  const handleSendMessage = async (overrideText?: string) => {
    const trimmed = (overrideText ?? inputValue).trim();
    if (!trimmed || isSending) {
      return;
    }

    setIsSending(true);
    setErrorMessage(null);

    try {
      const response = await sendChatMessage({
        conversationId: activeConversationId ?? undefined,
        message: trimmed,
        documentId: selectedDocumentId || undefined,
      });

      setInputValue("");
      setActiveConversationId(response.conversation.id);
      setMessages((prev) => [
        ...prev,
        response.userMessage,
        response.assistantMessage,
      ]);

      setConversations((prev) => {
        const filtered = prev.filter((c) => c.id !== response.conversation.id);
        return [response.conversation, ...filtered];
      });
    } catch (error) {
      setErrorMessage(getErrorMessage(error));
    } finally {
      setIsSending(false);
    }
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void handleSendMessage();
    }
  };

  const handleCopyMessage = async (messageId: string, content: string) => {
    try {
      await navigator.clipboard.writeText(content);
      setCopiedMessageId(messageId);
      setTimeout(() => setCopiedMessageId(null), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleCopyCitation = async (source: CitationSource) => {
    const text = `${source.filename} (${formatPageRange(source.pageStart, source.pageEnd)}): "${source.excerpt}"`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedCitationKey(source.chunkId);
      setTimeout(() => setCopiedCitationKey(null), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  const activeConversationTitle = React.useMemo(() => {
    if (!activeConversationId) return "New conversation";
    return (
      conversations.find((c) => c.id === activeConversationId)?.title ??
      "Conversation"
    );
  }, [activeConversationId, conversations]);

  const selectedDocumentName = React.useMemo(() => {
    if (!selectedDocumentId) {
      return `All ready documents (${readyDocuments.length})`;
    }
    return (
      readyDocuments.find((d) => d.id === selectedDocumentId)?.filename ??
      "Selected document"
    );
  }, [selectedDocumentId, readyDocuments]);

  const filteredConversations = React.useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter((c) => c.title.toLowerCase().includes(q));
  }, [conversations, historySearch]);

  if (isInitialLoading) {
    return (
      <div className="flex items-center justify-center rounded-md border border-border bg-card py-20">
        <GeometricLoader label="Loading research workspace..." />
      </div>
    );
  }

  if (readyDocuments.length === 0) {
    return (
      <EmptyState
        icon={FileText}
        title="No processed documents ready for chat"
        description={`Upload and process at least one PDF document so ${BRAND.name} can generate embeddings and answer questions grounded in your files.`}
        action={
          <Link href="/documents">
            <Button>
              <FileText className="h-4 w-4" />
              <span>Go to Documents</span>
            </Button>
          </Link>
        }
      />
    );
  }

  return (
    <div className="relative flex h-[calc(100vh-8.5rem)] min-h-[560px] overflow-hidden rounded-md border border-border bg-card md:h-[calc(100vh-6.25rem)]">
      {/* Main Full-Width Conversation Column (72-78% when source panel is open) */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Clean Chat Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-card px-4 py-2.5 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setHistoryOpen(true)}
            >
              <History className="h-3.5 w-3.5" />
              <span>History</span>
              {conversations.length > 0 ? (
                <span className="ml-0.5 text-[11px] text-muted-foreground">
                  ({conversations.length})
                </span>
              ) : null}
            </Button>

            <h1 className="truncate text-sm font-semibold text-foreground">
              {activeConversationTitle}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="document-scope-select" className="sr-only">
              Document scope
            </label>
            <select
              id="document-scope-select"
              value={selectedDocumentId}
              onChange={(e) => setSelectedDocumentId(e.target.value)}
              disabled={isSending}
              className="h-8 max-w-[200px] rounded-md border border-input bg-background px-2.5 text-xs font-medium text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring sm:max-w-xs"
            >
              <option value="">
                All ready documents ({readyDocuments.length})
              </option>
              {readyDocuments.map((doc) => (
                <option key={doc.id} value={doc.id}>
                  {doc.filename}
                </option>
              ))}
            </select>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleNewConversation}
            >
              <MessageSquarePlus className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">New chat</span>
            </Button>
          </div>
        </div>

        {/* Reading-Oriented Conversation Stream */}
        <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-8">
          <div className="mx-auto max-w-3xl space-y-8">
            {errorMessage ? (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-md border border-[#111111]/25 bg-background p-3 text-xs text-foreground"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{errorMessage}</span>
              </div>
            ) : null}

            {isLoadingMessages ? (
              <div className="flex items-center justify-center py-16">
                <GeometricLoader label="Loading conversation..." />
              </div>
            ) : messages.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-center">
                <div className="flex h-10 w-10 items-center justify-center rounded-md border border-border bg-background text-foreground">
                  <MessageSquare className="h-5 w-5" />
                </div>
                <h2 className="mt-4 font-serif text-2xl text-foreground">
                  Ask a question about your documents
                </h2>
                <p className="mt-1.5 max-w-md text-xs leading-relaxed text-muted-foreground">
                  Searching across{" "}
                  <strong className="font-medium text-foreground">
                    {selectedDocumentName}
                  </strong>
                  . Every factual claim is backed by clickable page citations.
                </p>

                <div className="mt-7 grid w-full max-w-xl gap-2 text-left sm:grid-cols-3">
                  {SUGGESTED_QUESTIONS.map((suggestion) => (
                    <button
                      key={suggestion}
                      type="button"
                      onClick={() => void handleSendMessage(suggestion)}
                      disabled={isSending}
                      className="rounded-md border border-border bg-background/60 p-3 text-xs leading-relaxed text-foreground transition-colors hover:border-[#111111]/40 hover:bg-background focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                    >
                      {suggestion}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((msg, index) => {
                const isUser = msg.role === "user";
                const isLatestAssistant =
                  !isUser && index === messages.length - 1;

                if (isUser) {
                  return (
                    <div
                      key={msg.id}
                      className="border-l-2 border-[#111111] pl-4"
                    >
                      <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                        You
                      </p>
                      <p className="mt-1 whitespace-pre-wrap break-words text-sm font-medium leading-relaxed text-foreground">
                        {msg.content}
                      </p>
                    </div>
                  );
                }

                return (
                  <article
                    key={msg.id}
                    ref={isLatestAssistant ? latestAssistantRef : undefined}
                    className="scroll-mt-4 space-y-4 border-b border-border pb-7 last:border-b-0"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                        {BRAND.name}
                      </p>
                      <button
                        type="button"
                        onClick={() =>
                          void handleCopyMessage(msg.id, msg.content)
                        }
                        aria-label="Copy response"
                        className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                      >
                        {copiedMessageId === msg.id ? (
                          <>
                            <Check className="h-3 w-3" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>
                    </div>

                    <MarkdownMessage
                      content={msg.content}
                      sources={msg.sources}
                      onCitationClick={handleOpenCitation}
                    />

                    {msg.sources.length > 0 ? (
                      <div className="space-y-2 pt-1">
                        <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                          Sources ({msg.sources.length})
                        </p>
                        <div className="grid gap-2 sm:grid-cols-2">
                          {msg.sources.map((source, idx) => (
                            <button
                              key={source.chunkId}
                              type="button"
                              onClick={() =>
                                void handleOpenCitation(source, idx + 1)
                              }
                              className={cn(
                                "flex flex-col items-start rounded-md border p-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring",
                                activeCitation?.chunkId === source.chunkId
                                  ? "border-[#111111] bg-background"
                                  : "border-border bg-card hover:border-[#111111]/40 hover:bg-background/60"
                              )}
                            >
                              <div className="flex w-full items-center justify-between gap-2">
                                <span className="inline-flex items-center gap-1.5 truncate text-xs font-semibold text-foreground">
                                  <BookOpen className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                                  <span className="truncate">
                                    [{idx + 1}] {source.filename}
                                  </span>
                                </span>
                                <Badge
                                  variant="secondary"
                                  className="shrink-0 text-[10px]"
                                >
                                  {formatPageRange(
                                    source.pageStart,
                                    source.pageEnd
                                  )}
                                </Badge>
                              </div>
                              <p className="mt-1 line-clamp-2 text-[11px] leading-snug text-muted-foreground">
                                {source.excerpt}
                              </p>
                              <span className="mt-1.5 text-[10px] font-medium text-foreground">
                                {Math.round(source.similarity * 100)}% match ·
                                Inspect
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>
                    ) : null}
                  </article>
                );
              })
            )}

            {isSending ? (
              <div className="py-2">
                <GeometricLoader label="Preparing your answer..." />
              </div>
            ) : null}

            <div ref={messagesEndRef} />
          </div>
        </div>

        {/* Prominent Spacious Composer */}
        <div className="border-t border-border bg-card px-4 py-3.5 sm:px-8">
          <div className="mx-auto max-w-3xl space-y-2">
            <div className="flex items-end gap-2.5">
              <textarea
                rows={2}
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Ask a question about your uploaded PDFs…"
                disabled={isSending}
                className="min-h-[52px] max-h-40 flex-1 resize-none rounded-md border border-input bg-background px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus-visible:border-[#111111] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#111111] disabled:opacity-50"
              />
              <Button
                type="button"
                onClick={() => void handleSendMessage()}
                disabled={isSending || !inputValue.trim()}
                aria-label="Send message"
                className="h-[52px] px-5"
              >
                {isSending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
                <span className="hidden sm:inline">Send</span>
              </Button>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
              <span>Scope: {selectedDocumentName}</span>
              <span>
                Enter to send · Shift+Enter for new line · Ctrl+K commands
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Contextual Collapsible Source Panel (Desktop side panel ~26% width, Mobile overlay) */}
      {activeCitation ? (
        <aside
          role="dialog"
          aria-modal="false"
          aria-label={`Source preview for ${activeCitation.filename}`}
          className="fixed inset-0 z-40 flex justify-end bg-[#111111]/30 lg:static lg:inset-auto lg:z-auto lg:w-[340px] lg:shrink-0 lg:bg-transparent xl:w-[380px]"
        >
          <div className="flex h-full w-full max-w-md flex-col border-l border-border bg-card lg:max-w-none">
            <div className="flex items-center justify-between border-b border-border px-4 py-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  {activeCitationNumber ? (
                    <Badge variant="default" className="shrink-0 text-[10px]">
                      Source {activeCitationNumber}
                    </Badge>
                  ) : null}
                  <h3 className="truncate text-xs font-semibold text-foreground">
                    {activeCitation.filename}
                  </h3>
                </div>
                <p className="mt-1 text-[11px] text-muted-foreground">
                  Referenced:{" "}
                  {formatPageRange(
                    activeCitation.pageStart,
                    activeCitation.pageEnd
                  )}{" "}
                  · Chunk {activeCitation.chunkIndex + 1}
                </p>
              </div>
              <div className="flex items-center gap-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => void handleCopyCitation(activeCitation)}
                  aria-label="Copy citation reference"
                  title="Copy citation reference"
                >
                  {copiedCitationKey === activeCitation.chunkId ? (
                    <Check className="h-3.5 w-3.5" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => {
                    setActiveCitation(null);
                    setActiveCitationNumber(null);
                  }}
                  aria-label="Close source preview"
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto p-4">
              <div className="rounded-md border border-[#111111]/25 bg-background p-3">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-foreground">
                  Cited Supporting Excerpt
                </p>
                <p className="mt-1 text-xs leading-relaxed text-foreground">
                  {activeCitation.excerpt}
                </p>
              </div>
              {isLoadingPreview ? (
                <div className="flex items-center gap-2 py-8 text-xs text-muted-foreground">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Loading document excerpt…</span>
                </div>
              ) : previewError ? (
                <div
                  role="alert"
                  className="rounded-md border border-[#111111]/25 bg-background p-3 text-xs text-foreground"
                >
                  {previewError}
                </div>
              ) : (
                previewChunks.map((chunk) => {
                  const isCited = chunk.id === activeCitation.chunkId;
                  return (
                    <article
                      key={chunk.id}
                      ref={isCited ? citedChunkRef : undefined}
                      className={cn(
                        "rounded-md border p-3 transition-colors",
                        isCited
                          ? "border-[#111111] bg-background"
                          : "border-border bg-card"
                      )}
                    >
                      <div className="mb-1.5 flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold text-foreground">
                          Chunk {chunk.chunkIndex + 1} ·{" "}
                          {formatPageRange(chunk.pageStart, chunk.pageEnd)}
                        </span>
                        {isCited ? (
                          <Badge variant="default" className="text-[10px]">
                            Cited excerpt
                          </Badge>
                        ) : null}
                      </div>
                      <pre className="whitespace-pre-wrap break-words font-sans text-xs leading-relaxed text-foreground">
                        {chunk.content}
                      </pre>
                    </article>
                  );
                })
              )}
            </div>
          </div>
        </aside>
      ) : null}

      {/* Collapsible Conversation History Drawer (with Search & Delete) */}
      {historyOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Conversation history"
          className="fixed inset-0 z-50 flex bg-[#111111]/35"
          onClick={() => setHistoryOpen(false)}
        >
          <div
            className="flex h-full w-80 max-w-[85vw] flex-col border-r border-border bg-card"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-border px-4 py-3">
              <span className="text-xs font-semibold uppercase tracking-wider text-foreground">
                Conversations
              </span>
              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleNewConversation}
                  className="h-7 px-2 text-xs"
                >
                  <MessageSquarePlus className="h-3.5 w-3.5" />
                  <span>New</span>
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => setHistoryOpen(false)}
                  aria-label="Close conversation history"
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
            </div>

            <div className="border-b border-border p-3">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
                <Input
                  type="search"
                  value={historySearch}
                  onChange={(e) => setHistorySearch(e.target.value)}
                  placeholder="Search conversations…"
                  aria-label="Search conversations"
                  className="h-8 pl-8 text-xs"
                />
              </div>
            </div>

            <div className="flex-1 space-y-1 overflow-y-auto p-2.5">
              {filteredConversations.length === 0 ? (
                <p className="px-2 py-8 text-center text-xs text-muted-foreground">
                  {conversations.length === 0
                    ? "No conversations yet. Ask a question to start one."
                    : "No conversations match your search."}
                </p>
              ) : (
                filteredConversations.map((conv) => {
                  const isActive = conv.id === activeConversationId;
                  return (
                    <div
                      key={conv.id}
                      className={cn(
                        "group flex items-center justify-between gap-2 rounded-md px-2.5 py-2 text-left text-xs transition-colors",
                        isActive
                          ? "bg-secondary text-foreground"
                          : "text-muted-foreground hover:bg-secondary/60 hover:text-foreground"
                      )}
                    >
                      <button
                        type="button"
                        onClick={() => void handleSelectConversation(conv.id)}
                        className="min-w-0 flex-1 rounded text-left focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                      >
                        <p className="truncate font-medium text-foreground">
                          {conv.title}
                        </p>
                        <p className="mt-0.5 text-[11px] text-muted-foreground">
                          {formatDateLabel(conv.updatedAt)}
                        </p>
                      </button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={(e) =>
                          void handleDeleteConversation(e, conv.id)
                        }
                        disabled={deletingId === conv.id}
                        aria-label={`Delete conversation ${conv.title}`}
                        className="h-7 w-7 shrink-0 opacity-70 hover:text-foreground group-hover:opacity-100"
                      >
                        {deletingId === conv.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="h-3.5 w-3.5" />
                        )}
                      </Button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

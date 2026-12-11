"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertCircle,
  BookOpen,
  FileText,
  History,
  Loader2,
  MessageSquare,
  MessageSquarePlus,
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
import { EmptyState } from "@/components/shared/empty-state";
import { MarkdownMessage } from "@/components/chat/markdown-message";
import { BRAND } from "@/lib/brand";
import { cn } from "@/lib/utils";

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

  const [inputValue, setInputValue] = React.useState("");
  const [isInitialLoading, setIsInitialLoading] = React.useState(true);
  const [isLoadingMessages, setIsLoadingMessages] = React.useState(false);
  const [isSending, setIsSending] = React.useState(false);
  const [deletingId, setDeletingId] = React.useState<string | null>(null);
  const [mobileHistoryOpen, setMobileHistoryOpen] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  // Citation preview state (authenticated chunk viewer, no public storage URLs)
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
  const messagesEndRef = React.useRef<HTMLDivElement>(null);

  const scrollToBottom = React.useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, []);

  React.useEffect(() => {
    scrollToBottom();
  }, [messages.length, isSending, scrollToBottom]);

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
    setMobileHistoryOpen(false);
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
    setErrorMessage(null);
    setMobileHistoryOpen(false);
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

  const handleSendMessage = async () => {
    const trimmed = inputValue.trim();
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

  if (isInitialLoading) {
    return (
      <div className="flex items-center justify-center rounded-md border border-border bg-card py-16">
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
              <span>Go to My Documents</span>
            </Button>
          </Link>
        }
      />
    );
  }

  const conversationListPanel = (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-border p-3">
        <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Conversations
        </span>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={handleNewConversation}
          className="h-8 gap-1.5 px-2.5 text-xs"
        >
          <MessageSquarePlus className="h-3.5 w-3.5" />
          <span>New chat</span>
        </Button>
      </div>

      <div className="flex-1 space-y-1 overflow-y-auto p-2">
        {conversations.length === 0 ? (
          <p className="px-2 py-6 text-center text-xs text-muted-foreground">
            No conversations yet. Ask a question to start one.
          </p>
        ) : (
          conversations.map((conv) => {
            const isActive = conv.id === activeConversationId;
            return (
              <div
                key={conv.id}
                className={cn(
                  "group flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-colors",
                  isActive
                    ? "bg-accent text-accent-foreground"
                    : "text-muted-foreground hover:bg-secondary/70 hover:text-foreground"
                )}
              >
                <button
                  type="button"
                  onClick={() => void handleSelectConversation(conv.id)}
                  className="min-w-0 flex-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded"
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
                  onClick={(e) => void handleDeleteConversation(e, conv.id)}
                  disabled={deletingId === conv.id}
                  aria-label={`Delete conversation ${conv.title}`}
                  className="h-7 w-7 shrink-0 opacity-70 hover:text-destructive group-hover:opacity-100"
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
  );

  return (
    <div className="relative flex h-[calc(100vh-10.5rem)] min-h-[520px] overflow-hidden rounded-md border border-border bg-card md:h-[calc(100vh-8rem)]">
      {/* Desktop conversation sidebar */}
      <aside className="hidden w-64 shrink-0 border-r border-border bg-background/40 md:block">
        {conversationListPanel}
      </aside>

      {/* Mobile conversation drawer */}
      {mobileHistoryOpen ? (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div
            className="fixed inset-0 bg-[#111111]/35"
            onClick={() => setMobileHistoryOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 flex h-full w-72 flex-col bg-card">
            <div className="flex items-center justify-between border-b border-border px-3 py-2">
              <span className="text-xs font-semibold">History</span>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => setMobileHistoryOpen(false)}
                aria-label="Close conversation history"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
            <div className="flex-1 overflow-hidden">
              {conversationListPanel}
            </div>
          </div>
        </div>
      ) : null}

      {/* Main chat area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Chat toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-card px-4 py-2.5">
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setMobileHistoryOpen(true)}
              className="md:hidden"
            >
              <History className="h-3.5 w-3.5" />
              <span>History</span>
            </Button>

            <label
              htmlFor="document-scope-select"
              className="text-xs font-medium text-muted-foreground"
            >
              Scope:
            </label>
            <select
              id="document-scope-select"
              value={selectedDocumentId}
              onChange={(e) => setSelectedDocumentId(e.target.value)}
              disabled={isSending}
              className="h-8 max-w-[220px] rounded-md border border-input bg-background px-2.5 text-xs font-medium text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring sm:max-w-xs"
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
          </div>

          <span className="text-[11px] font-medium text-muted-foreground">
            Grounded Retrieval
          </span>
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-8">
          <div className="mx-auto max-w-3xl space-y-6">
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
              <div className="flex items-center justify-center py-12">
                <GeometricLoader label="Loading conversation..." />
              </div>
            ) : messages.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-14 text-center">
                <div className="flex h-10 w-10 items-center justify-center rounded-md border border-border bg-background text-foreground">
                  <MessageSquare className="h-5 w-5" />
                </div>
                <h3 className="mt-4 font-serif text-xl text-foreground">
                  Ask a question about your documents
                </h3>
                <p className="mt-1.5 max-w-md text-xs leading-relaxed text-muted-foreground">
                  {BRAND.name} searches your uploaded PDFs and writes grounded
                  answers with verifiable inline page citations.
                </p>
              </div>
            ) : (
              messages.map((msg) => {
                const isUser = msg.role === "user";
                return (
                  <div
                    key={msg.id}
                    className={cn(
                      "flex flex-col gap-2.5",
                      isUser ? "items-end" : "items-start"
                    )}
                  >
                    <div
                      className={cn(
                        "max-w-[92%] rounded-md px-4 py-3 text-sm leading-relaxed sm:max-w-[84%]",
                        isUser
                          ? "bg-[#111111] text-white"
                          : "border border-border bg-background/60 text-foreground"
                      )}
                    >
                      {isUser ? (
                        <p className="whitespace-pre-wrap break-words">
                          {msg.content}
                        </p>
                      ) : (
                        <MarkdownMessage
                          content={msg.content}
                          sources={msg.sources}
                          onCitationClick={handleOpenCitation}
                        />
                      )}
                    </div>

                    {!isUser && msg.sources.length > 0 ? (
                      <div className="w-full max-w-[92%] space-y-2 sm:max-w-[84%]">
                        <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                          Sources ({msg.sources.length})
                        </p>
                        <div className="grid gap-2 sm:grid-cols-2">
                          {msg.sources.map((source, idx) => (
                            <button
                              key={source.chunkId}
                              type="button"
                              onClick={() => void handleOpenCitation(source, idx + 1)}
                              className="flex flex-col items-start rounded-md border border-border bg-card p-2.5 text-left transition-colors hover:border-[#111111]/40 hover:bg-background focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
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
                  </div>
                );
              })
            )}

            {isSending ? (
              <div className="flex items-start">
                <div className="rounded-md border border-border bg-background/60 px-4 py-3">
                  <GeometricLoader label="Preparing your answer..." />
                </div>
              </div>
            ) : null}

            <div ref={messagesEndRef} />
          </div>
        </div>

        {/* Input composer */}
        <div className="border-t border-border bg-card px-4 py-3 sm:px-8">
          <div className="mx-auto flex max-w-3xl items-end gap-2">
            <textarea
              rows={2}
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Ask a question about your uploaded PDFs… (Enter to send, Shift+Enter for new line)"
              disabled={isSending}
              className="min-h-[44px] max-h-36 flex-1 resize-none rounded-md border border-input bg-background px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus-visible:border-[#111111] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#111111] disabled:opacity-50"
            />
            <Button
              type="button"
              onClick={() => void handleSendMessage()}
              disabled={isSending || !inputValue.trim()}
              aria-label="Send message"
              className="h-11 px-4"
            >
              {isSending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
              <span className="hidden sm:inline">Send</span>
            </Button>
          </div>
        </div>
      </div>

      {/* Clickable citation document preview modal */}
      {activeCitation ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Source preview for ${activeCitation.filename}`}
          className="fixed inset-0 z-50 flex items-center justify-end bg-[#111111]/35"
        >
          <div className="flex h-full w-full max-w-lg flex-col border-l border-border bg-card">
            <div className="flex items-center justify-between border-b border-border px-5 py-4">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  {activeCitationNumber ? (
                    <Badge variant="default" className="shrink-0 text-[10px]">
                      Source {activeCitationNumber}
                    </Badge>
                  ) : null}
                  <h3 className="truncate text-sm font-semibold text-foreground">
                    {activeCitation.filename}
                  </h3>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  Referenced:{" "}
                  {formatPageRange(
                    activeCitation.pageStart,
                    activeCitation.pageEnd
                  )}{" "}
                  · Chunk {activeCitation.chunkIndex + 1}
                </p>
              </div>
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

            <div className="flex-1 space-y-3 overflow-y-auto p-5">
              <div className="rounded-md border border-[#111111]/25 bg-background p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-foreground">
                  Cited Supporting Excerpt
                </p>
                <p className="mt-1 text-xs leading-relaxed text-foreground">
                  {activeCitation.excerpt}
                </p>
              </div>
              {isLoadingPreview ? (
                <div className="flex items-center gap-2 py-8 text-sm text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" />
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
                        "rounded-md border p-3.5 transition-colors",
                        isCited
                          ? "border-[#111111] bg-background"
                          : "border-border bg-card"
                      )}
                    >
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-foreground">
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
        </div>
      ) : null}
    </div>
  );
}

"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  ArrowUpRight,
  FileText,
  FileUp,
  Loader2,
  MessageSquare,
  Upload,
} from "lucide-react";
import type { ConversationSummary, DocumentMetadata } from "@virallens/shared";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import {
  ApiClientError,
  fetchConversations,
  fetchDocuments,
} from "@/lib/api";
import { BRAND } from "@/lib/brand";

const QUICK_START_PROMPTS = [
  "Summarize the main findings across my uploaded documents.",
  "What key dates, milestones, or metrics are mentioned?",
  "List any risks, limitations, or open questions noted in the files.",
] as const;

function formatFileSize(fileSize: number): string {
  if (fileSize < 1024 * 1024) {
    return `${Math.max(1, Math.round(fileSize / 1024))} KB`;
  }
  return `${(fileSize / (1024 * 1024)).toFixed(1)} MB`;
}

function getStatusText(status: DocumentMetadata["status"]): string {
  switch (status) {
    case "ready":
    case "processed":
      return "Ready";
    case "extracting":
    case "processing":
      return "Extracting";
    case "embedding":
      return "Embedding";
    case "failed":
      return "Failed";
    case "uploaded":
      return "Uploaded";
    default:
      return "Uploading";
  }
}

export function DashboardOverview() {
  const router = useRouter();
  const [documents, setDocuments] = React.useState<DocumentMetadata[]>([]);
  const [conversations, setConversations] = React.useState<ConversationSummary[]>(
    []
  );
  const [isLoading, setIsLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState<string | null>(null);

  React.useEffect(() => {
    let isMounted = true;

    const loadWorkspace = async () => {
      try {
        const [docsRes, convsRes] = await Promise.all([
          fetchDocuments(),
          fetchConversations(),
        ]);
        if (isMounted) {
          setDocuments(docsRes.documents);
          setConversations(convsRes);
          setLoadError(null);
        }
      } catch (err) {
        if (isMounted) {
          setLoadError(
            err instanceof ApiClientError
              ? err.message
              : "Workspace data could not be loaded."
          );
        }
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    };

    void loadWorkspace();
    return () => {
      isMounted = false;
    };
  }, []);

  const readyCount = documents.filter(
    (d) => d.status === "ready" || d.status === "processed"
  ).length;

  return (
    <div className="space-y-10">
      {/* Editorial Welcome Header */}
      <section className="flex flex-col justify-between gap-6 border-b border-border pb-8 sm:flex-row sm:items-end">
        <div className="max-w-2xl space-y-2.5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
            {BRAND.name} · {BRAND.tagline}
          </p>
          <h1 className="insighter-fade-up font-serif text-3xl tracking-tight text-foreground sm:text-4xl">
            Your research workspace
          </h1>
          <p className="insighter-fade-up-delay text-sm leading-relaxed text-muted-foreground">
            {BRAND.description}
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2.5">
          <Button type="button" onClick={() => router.push("/documents")}>
            <Upload className="h-4 w-4" />
            <span>Upload Document</span>
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => router.push("/chat")}
          >
            <MessageSquare className="h-4 w-4" />
            <span>Open Chat</span>
          </Button>
        </div>
      </section>

      {/* Inline Workspace Summary */}
      <section
        aria-label="Workspace summary"
        className="flex flex-wrap items-center gap-x-6 gap-y-2 border-b border-border pb-4 text-xs text-muted-foreground"
      >
        <span>
          <strong className="font-semibold text-foreground">
            {isLoading || loadError ? "—" : documents.length}
          </strong>{" "}
          {documents.length === 1 ? "document" : "documents"}
        </span>
        <span aria-hidden="true">·</span>
        <span>
          <strong className="font-semibold text-foreground">
            {isLoading || loadError ? "—" : readyCount}
          </strong>{" "}
          ready for retrieval
        </span>
        <span aria-hidden="true">·</span>
        <span>
          <strong className="font-semibold text-foreground">
            {isLoading || loadError ? "—" : conversations.length}
          </strong>{" "}
          {conversations.length === 1 ? "conversation" : "conversations"}
        </span>
      </section>

      {loadError ? (
        <div
          role="alert"
          className="rounded-md border border-[#111111]/25 bg-card p-4 text-xs text-foreground"
        >
          {loadError}
        </div>
      ) : null}

      {/* Onboarding / Quick-Start Section */}
      {!isLoading && readyCount === 0 ? (
        <section
          aria-label="Getting started"
          className="rounded-md border border-border bg-card p-6"
        >
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
            Getting Started
          </p>
          <div className="mt-4 grid gap-6 md:grid-cols-3">
            <div className="space-y-1">
              <span className="font-mono text-xs text-muted-foreground">
                01
              </span>
              <h2 className="text-sm font-semibold text-foreground">
                Upload a PDF
              </h2>
              <p className="text-xs leading-relaxed text-muted-foreground">
                Add a PDF to your private archive in Documents.
              </p>
            </div>
            <div className="space-y-1">
              <span className="font-mono text-xs text-muted-foreground">
                02
              </span>
              <h2 className="text-sm font-semibold text-foreground">
                Extract &amp; Index
              </h2>
              <p className="text-xs leading-relaxed text-muted-foreground">
                Insighter preserves page numbers and builds vector embeddings.
              </p>
            </div>
            <div className="space-y-1">
              <span className="font-mono text-xs text-muted-foreground">
                03
              </span>
              <h2 className="text-sm font-semibold text-foreground">
                Ask Grounded Questions
              </h2>
              <p className="text-xs leading-relaxed text-muted-foreground">
                Open Chat to ask questions and inspect clickable page citations.
              </p>
            </div>
          </div>
        </section>
      ) : !isLoading && readyCount > 0 ? (
        <section aria-label="Quick start questions" className="space-y-3">
          <h2 className="text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">
            Quick Start Prompts
          </h2>
          <div className="grid gap-3 md:grid-cols-3">
            {QUICK_START_PROMPTS.map((prompt) => (
              <Link
                key={prompt}
                href={`/chat?prompt=${encodeURIComponent(prompt)}`}
                className="group flex items-start justify-between gap-3 rounded-md border border-border bg-card p-4 text-left transition-colors hover:border-[#111111]/40"
              >
                <span className="text-xs leading-relaxed text-foreground">
                  {prompt}
                </span>
                <ArrowRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-foreground" />
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      {/* Two-Column Editorial Index */}
      <div className="grid gap-8 lg:grid-cols-2">
        {/* Recent Documents */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">
              Recent Documents
            </h2>
            <Link
              href="/documents"
              className="inline-flex items-center gap-1 text-xs font-medium text-foreground hover:underline"
            >
              <span>View archive</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {isLoading ? (
            <div className="flex items-center gap-2 rounded-md border border-border bg-card p-8 text-xs text-muted-foreground">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              <span>Loading documents…</span>
            </div>
          ) : documents.length === 0 ? (
            <EmptyState
              icon={FileUp}
              title="No documents yet"
              description="Upload a PDF to extract text, generate embeddings, and ask grounded questions."
              action={
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => router.push("/documents")}
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>Upload your first PDF</span>
                </Button>
              }
            />
          ) : (
            <div className="divide-y divide-border rounded-md border border-border bg-card">
              {documents.slice(0, 5).map((doc) => (
                <Link
                  key={doc.id}
                  href="/documents"
                  className="flex items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-background/70"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <FileText className="h-4 w-4 shrink-0 text-muted-foreground" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-foreground">
                        {doc.filename}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {formatFileSize(doc.fileSize)} ·{" "}
                        {new Date(doc.createdAt).toLocaleDateString()}
                      </p>
                    </div>
                  </div>
                  <span className="inline-flex shrink-0 items-center gap-1.5 text-xs font-medium text-foreground">
                    <span
                      className={
                        doc.status === "ready" || doc.status === "processed"
                          ? "h-1.5 w-1.5 rounded-full bg-[#111111]"
                          : doc.status === "failed"
                            ? "h-1.5 w-1.5 rounded-full border border-[#111111]"
                            : "h-1.5 w-1.5 rounded-full bg-[#737373]"
                      }
                    />
                    {getStatusText(doc.status)}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </section>

        {/* Recent Conversations */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">
              Recent Conversations
            </h2>
            <Link
              href="/chat"
              className="inline-flex items-center gap-1 text-xs font-medium text-foreground hover:underline"
            >
              <span>New conversation</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {isLoading ? (
            <div className="flex items-center gap-2 rounded-md border border-border bg-card p-8 text-xs text-muted-foreground">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              <span>Loading conversations…</span>
            </div>
          ) : conversations.length === 0 ? (
            <EmptyState
              icon={MessageSquare}
              title="No conversations yet"
              description="Start a grounded research conversation once at least one PDF is ready for retrieval."
              action={
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => router.push("/chat")}
                >
                  <MessageSquare className="h-3.5 w-3.5" />
                  <span>Go to Chat</span>
                </Button>
              }
            />
          ) : (
            <div className="divide-y divide-border rounded-md border border-border bg-card">
              {conversations.slice(0, 5).map((conv) => (
                <Link
                  key={conv.id}
                  href={`/chat?conversationId=${encodeURIComponent(conv.id)}`}
                  className="flex items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-background/70"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <MessageSquare className="h-4 w-4 shrink-0 text-muted-foreground" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-foreground">
                        {conv.title}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        Updated {new Date(conv.updatedAt).toLocaleDateString()}
                      </p>
                    </div>
                  </div>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    Continue →
                  </span>
                </Link>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

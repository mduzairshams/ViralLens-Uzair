"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  Activity,
  BookOpen,
  CheckCircle2,
  FileText,
  FileUp,
  Loader2,
  MessageSquareText,
  Upload,
} from "lucide-react";
import type { DocumentMetadata } from "@virallens/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { EmptyState } from "@/components/shared/empty-state";
import { useHealthCheck } from "@/hooks/use-health-check";
import { ApiClientError, fetchDocuments, getApiBaseUrl } from "@/lib/api";

function formatFileSize(fileSize: number): string {
  if (fileSize < 1024 * 1024) {
    return `${Math.max(1, Math.round(fileSize / 1024))} KB`;
  }
  return `${(fileSize / (1024 * 1024)).toFixed(1)} MB`;
}

function getDocumentErrorMessage(error: unknown): string {
  if (error instanceof ApiClientError) {
    return error.message;
  }
  return "Your documents could not be loaded. Please try again.";
}

export function DashboardOverview() {
  const router = useRouter();
  const { status, data, error, lastCheckedAt, refresh } = useHealthCheck();
  const [documents, setDocuments] = React.useState<DocumentMetadata[]>([]);
  const [documentsLoading, setDocumentsLoading] = React.useState(true);
  const [documentsError, setDocumentsError] = React.useState<string | null>(
    null
  );

  React.useEffect(() => {
    let isMounted = true;

    const loadDocuments = async () => {
      try {
        const response = await fetchDocuments();
        if (isMounted) {
          setDocuments(response.documents);
          setDocumentsError(null);
        }
      } catch (requestError) {
        if (isMounted) {
          setDocumentsError(getDocumentErrorMessage(requestError));
        }
      } finally {
        if (isMounted) {
          setDocumentsLoading(false);
        }
      }
    };

    void loadDocuments();
    return () => {
      isMounted = false;
    };
  }, []);

  const stats = [
    {
      label: "Total Documents",
      value: documentsLoading || documentsError ? "—" : String(documents.length),
      helper: documentsError
        ? "Document count unavailable"
        : documentsLoading
          ? "Loading documents"
          : documents.length === 0
            ? "No PDFs uploaded yet"
            : "Private PDFs in your workspace",
      icon: FileText,
    },
    {
      label: "Indexed Pages",
      value: "—",
      helper: "PDF indexing is not enabled yet",
      icon: BookOpen,
    },
    {
      label: "Questions Asked",
      value: "—",
      helper: "Document chat is not enabled yet",
      icon: MessageSquareText,
    },
  ] as const;

  return (
    <div className="space-y-6">
      {/* Welcome hero card */}
      <Card className="overflow-hidden border-border/80 bg-gradient-to-br from-card via-card to-accent/40">
        <CardContent className="flex flex-col gap-6 p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8">
          <div className="max-w-2xl space-y-2.5">
            <Badge variant="default" className="w-fit">
              Document Intelligence Platform
            </Badge>
            <h2 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
              Welcome to ViralLens
            </h2>
            <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
              Upload PDF documents, build a searchable knowledge base, and
              receive AI-generated answers grounded in your source material
              using Retrieval-Augmented Generation.
            </p>
          </div>

          <div className="flex shrink-0 flex-col gap-2 sm:items-end">
            <Button
              type="button"
              size="lg"
              onClick={() => router.push("/documents")}
              className="w-full sm:w-auto"
            >
              <Upload className="h-4 w-4" />
              <span>Upload Document</span>
            </Button>
            <span className="text-xs text-muted-foreground">
              Secure PDF uploads are available
            </span>
          </div>
        </CardContent>
      </Card>

      <section aria-label="Document statistics">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {stats.map((stat) => {
            const Icon = stat.icon;
            return (
              <Card
                key={stat.label}
                className="transition-shadow duration-150 hover:shadow-md"
              >
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium text-muted-foreground">
                    {stat.label}
                  </CardTitle>
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent text-primary">
                    <Icon className="h-4 w-4" />
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-semibold tracking-tight text-foreground">
                    {stat.value}
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {stat.helper}
                  </p>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-3 lg:col-span-2">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-foreground">
              Recent Documents
            </h3>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => router.push("/documents")}
              className="h-7 px-2 text-xs"
            >
              View all
            </Button>
          </div>

          {documentsLoading ? (
            <Card>
              <CardContent className="flex items-center justify-center gap-2 py-12 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" />
                Loading your documents…
              </CardContent>
            </Card>
          ) : documentsError ? (
            <Card>
              <CardContent className="space-y-3 p-5">
                <p role="alert" className="text-sm text-rose-700">
                  {documentsError}
                </p>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => router.push("/documents")}
                >
                  Open My Documents
                </Button>
              </CardContent>
            </Card>
          ) : documents.length === 0 ? (
            <EmptyState
              icon={FileUp}
              title="No documents uploaded yet"
              description="Your private PDF library is empty. Upload a PDF to get started."
              action={
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => router.push("/documents")}
                >
                  <Upload className="h-4 w-4" />
                  <span>Upload Your First PDF</span>
                </Button>
              }
            />
          ) : (
            <Card>
              <CardContent className="divide-y divide-border p-0">
                {documents.slice(0, 4).map((document) => (
                  <div
                    key={document.id}
                    className="flex items-center gap-3 px-4 py-3.5"
                  >
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-accent text-primary">
                      {document.status === "processed" ? (
                        <CheckCircle2 className="h-4 w-4" />
                      ) : (
                        <FileText className="h-4 w-4" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-foreground">
                        {document.filename}
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {formatFileSize(document.fileSize)} ·{" "}
                        {new Date(document.createdAt).toLocaleDateString()}
                      </p>
                    </div>
                    <Badge
                      variant={
                        document.status === "processed"
                          ? "success"
                          : document.status === "failed"
                            ? "destructive"
                            : "warning"
                      }
                    >
                      {document.status === "failed"
                        ? "Processing failed"
                        : document.status === "processed"
                          ? "Processed"
                          : document.status === "processing"
                            ? "Processing"
                            : "Uploaded"}
                    </Badge>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
        </div>

        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-foreground">
              Backend Connectivity
            </h3>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => void refresh()}
              className="h-7 px-2 text-xs"
            >
              Recheck
            </Button>
          </div>

          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <CardTitle className="flex items-center gap-2 text-sm">
                  <Activity className="h-4 w-4 text-primary" />
                  <span>Express API Health</span>
                </CardTitle>
                <Badge
                  variant={
                    status === "connected"
                      ? "success"
                      : status === "checking"
                        ? "warning"
                        : "destructive"
                  }
                >
                  {status === "connected"
                    ? "Healthy"
                    : status === "checking"
                      ? "Checking"
                      : "Offline"}
                </Badge>
              </div>
              <CardDescription className="break-all text-xs">
                {getApiBaseUrl()}/health
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2.5 text-xs">
              <div className="rounded-lg border border-border bg-background/70 p-3">
                {status === "connected" && data ? (
                  <div className="space-y-1">
                    <p className="font-medium text-foreground">{data.message}</p>
                    <p className="text-muted-foreground">
                      Server time:{" "}
                      {new Date(data.timestamp).toLocaleTimeString()}
                    </p>
                  </div>
                ) : status === "checking" ? (
                  <p className="text-muted-foreground">
                    Connecting to Express backend...
                  </p>
                ) : (
                  <div className="space-y-1">
                    <p className="font-medium text-rose-600">
                      Backend unavailable
                    </p>
                    <p className="text-muted-foreground">
                      {error ||
                        "Start the Express server on port 5000 to verify connectivity."}
                    </p>
                  </div>
                )}
              </div>
              {lastCheckedAt ? (
                <p className="text-[11px] text-muted-foreground">
                  Last checked: {new Date(lastCheckedAt).toLocaleTimeString()}
                </p>
              ) : null}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

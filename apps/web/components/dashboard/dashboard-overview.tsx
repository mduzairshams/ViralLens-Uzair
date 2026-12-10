"use client";

import * as React from "react";
import {
  Activity,
  BookOpen,
  FileText,
  FileUp,
  Info,
  MessageSquareText,
  Upload,
} from "lucide-react";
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
import { getApiBaseUrl } from "@/lib/api";

const STAT_PLACEHOLDERS = [
  {
    label: "Total Documents",
    value: "0",
    helper: "No PDFs uploaded yet",
    icon: FileText,
  },
  {
    label: "Indexed Pages",
    value: "0",
    helper: "Vector indexing not yet enabled",
    icon: BookOpen,
  },
  {
    label: "Questions Asked",
    value: "0",
    helper: "RAG chat available in future phase",
    icon: MessageSquareText,
  },
] as const;

export function DashboardOverview() {
  const { status, data, error, lastCheckedAt, refresh } = useHealthCheck();
  const [uploadNoticeOpen, setUploadNoticeOpen] = React.useState(false);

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
              onClick={() => setUploadNoticeOpen((prev) => !prev)}
              className="w-full sm:w-auto"
            >
              <Upload className="h-4 w-4" />
              <span>Upload Document</span>
            </Button>
            <span className="text-xs text-muted-foreground">
              PDF ingestion coming in upcoming phases
            </span>
          </div>
        </CardContent>
      </Card>

      {/* Phase 0 notice when user clicks Upload */}
      {uploadNoticeOpen ? (
        <div
          role="status"
          className="flex items-start justify-between gap-4 rounded-xl border border-primary/20 bg-accent/70 p-4 text-sm text-foreground"
        >
          <div className="flex items-start gap-3">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
            <div>
              <p className="font-medium">
                Document upload is scheduled for a future phase
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Phase 0 establishes the monorepo, UI shell, and Express API
                health endpoint. Storage, PDF parsing, and embeddings will be
                added next.
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setUploadNoticeOpen(false)}
          >
            Dismiss
          </Button>
        </div>
      ) : null}

      {/* Document statistics placeholders */}
      <section aria-label="Document statistics">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {STAT_PLACEHOLDERS.map((stat) => {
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

      {/* Main grid: Recent documents empty state + Backend connectivity */}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-3 lg:col-span-2">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-foreground">
              Recent Documents
            </h3>
            <span className="text-xs text-muted-foreground">0 items</span>
          </div>

          <EmptyState
            icon={FileUp}
            title="No documents uploaded yet"
            description="Your document library is currently empty. Once PDF upload and indexing are enabled in the next phases, your uploaded files and processing status will appear here."
            action={
              <Button
                type="button"
                variant="outline"
                onClick={() => setUploadNoticeOpen(true)}
              >
                <Upload className="h-4 w-4" />
                <span>Upload Your First PDF</span>
              </Button>
            }
          />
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

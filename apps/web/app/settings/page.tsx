"use client";

import * as React from "react";
import {
  Activity,
  LogOut,
  RefreshCw,
  ShieldCheck,
  User,
} from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { useAuth } from "@/components/providers/auth-provider";
import { Button } from "@/components/ui/button";
import { useHealthCheck } from "@/hooks/use-health-check";
import { fetchDocuments, getApiBaseUrl } from "@/lib/api";
import { cn } from "@/lib/utils";

type ServiceState = "connected" | "checking" | "unavailable" | "not_verified";

function StatusIndicator({
  state,
  label,
}: {
  state: ServiceState;
  label: string;
}) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-foreground">
      <span
        aria-hidden="true"
        className={cn(
          "h-1.5 w-1.5 rounded-full",
          state === "connected"
            ? "bg-[#111111]"
            : state === "checking"
              ? "border border-[#737373] animate-pulse"
              : state === "not_verified"
                ? "bg-[#737373]"
                : "border-[1.5px] border-[#111111]"
        )}
      />
      <span>{label}</span>
    </span>
  );
}

export default function SettingsPage() {
  const { user, profile, isLoading, isConfigured, refreshProfile, signOut } =
    useAuth();
  const {
    status: apiStatus,
    data: healthData,
    error: healthError,
    lastCheckedAt,
    refresh: refreshHealth,
  } = useHealthCheck();

  const [hasEmbeddedDocs, setHasEmbeddedDocs] = React.useState<boolean | null>(
    null
  );

  React.useEffect(() => {
    let active = true;
    fetchDocuments()
      .then((res) => {
        if (!active) return;
        const anyReady = res.documents.some(
          (d) =>
            (d.status === "ready" || d.status === "processed") &&
            d.embeddingsCount > 0
        );
        setHasEmbeddedDocs(anyReady);
      })
      .catch(() => {
        if (active) setHasEmbeddedDocs(null);
      });
    return () => {
      active = false;
    };
  }, []);

  const supabaseState: ServiceState = !isConfigured
    ? "unavailable"
    : isLoading
      ? "checking"
      : profile && user
        ? "connected"
        : apiStatus === "offline"
          ? "unavailable"
          : "not_verified";

  const supabaseLabel =
    supabaseState === "connected"
      ? "Connected"
      : supabaseState === "checking"
        ? "Checking…"
        : supabaseState === "unavailable"
          ? "Unavailable"
          : "Not verified";

  const aiState: ServiceState =
    apiStatus === "offline"
      ? "unavailable"
      : hasEmbeddedDocs === true
        ? "connected"
        : "not_verified";

  const aiLabel =
    aiState === "connected"
      ? "Verified (embeddings active)"
      : aiState === "unavailable"
        ? "Unavailable (API offline)"
        : "Not verified (process a PDF or run Chat)";

  return (
    <AppShell>
      <div className="max-w-3xl space-y-8">
        <div className="border-b border-border pb-6">
          <h1 className="font-serif text-3xl tracking-tight text-foreground">
            Settings
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Manage your account, review system connection status, and inspect
            workspace security.
          </p>
        </div>

        {/* 1. Account Information */}
        <section className="rounded-md border border-border bg-card">
          <div className="flex items-center justify-between border-b border-border px-5 py-4">
            <div className="flex items-center gap-2">
              <User className="h-4 w-4 text-foreground" />
              <h2 className="text-sm font-semibold text-foreground">
                Account Information
              </h2>
            </div>
            <StatusIndicator
              state={profile ? "connected" : isLoading ? "checking" : "not_verified"}
              label={profile ? "Verified" : isLoading ? "Loading" : "Session active"}
            />
          </div>

          <div className="divide-y divide-border px-5 text-sm">
            {isLoading ? (
              <p className="py-5 text-xs text-muted-foreground">
                Loading profile...
              </p>
            ) : (
              <>
                <div className="grid gap-1 py-3.5 sm:grid-cols-3 sm:items-center">
                  <span className="text-xs font-medium text-muted-foreground">
                    Full Name
                  </span>
                  <span className="font-medium text-foreground sm:col-span-2">
                    {profile?.fullName || "Not provided"}
                  </span>
                </div>
                <div className="grid gap-1 py-3.5 sm:grid-cols-3 sm:items-center">
                  <span className="text-xs font-medium text-muted-foreground">
                    Email Address
                  </span>
                  <span className="font-medium text-foreground sm:col-span-2">
                    {profile?.email || user?.email || "Unavailable"}
                  </span>
                </div>
                <div className="grid gap-1 py-3.5 sm:grid-cols-3 sm:items-center">
                  <span className="text-xs font-medium text-muted-foreground">
                    User ID
                  </span>
                  <span className="break-all font-mono text-xs text-muted-foreground sm:col-span-2">
                    {profile?.id || user?.id || "Unavailable"}
                  </span>
                </div>
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 border-t border-border bg-background/60 px-5 py-3">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void refreshProfile()}
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Refresh profile</span>
            </Button>
            <Button
              type="button"
              variant="default"
              size="sm"
              onClick={() => void signOut()}
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Sign out</span>
            </Button>
          </div>
        </section>

        {/* 2. System Connection Status (moved from global top navigation) */}
        <section className="rounded-md border border-border bg-card">
          <div className="flex items-center justify-between border-b border-border px-5 py-4">
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-foreground" />
              <h2 className="text-sm font-semibold text-foreground">
                System Connection Status
              </h2>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void refreshHealth()}
              disabled={apiStatus === "checking"}
            >
              <RefreshCw
                className={cn(
                  "h-3.5 w-3.5",
                  apiStatus === "checking" && "animate-spin"
                )}
              />
              <span>Recheck</span>
            </Button>
          </div>

          <div className="divide-y divide-border px-5 text-sm">
            {/* Backend API */}
            <div className="grid gap-2 py-3.5 sm:grid-cols-3 sm:items-center">
              <div>
                <p className="text-xs font-medium text-foreground">
                  Backend API
                </p>
                <p className="text-[11px] text-muted-foreground">
                  {getApiBaseUrl()}/health
                </p>
              </div>
              <div className="sm:col-span-2">
                <StatusIndicator
                  state={
                    apiStatus === "connected"
                      ? "connected"
                      : apiStatus === "checking"
                        ? "checking"
                        : "unavailable"
                  }
                  label={
                    apiStatus === "connected"
                      ? `Connected · ${healthData?.message ?? "Running"}`
                      : apiStatus === "checking"
                        ? "Checking…"
                        : `Unavailable · ${healthError || "Server unreachable"}`
                  }
                />
                {lastCheckedAt ? (
                  <p className="mt-0.5 text-[11px] text-muted-foreground">
                    Last checked:{" "}
                    {new Date(lastCheckedAt).toLocaleTimeString()}
                  </p>
                ) : null}
              </div>
            </div>

            {/* Supabase Auth & Database */}
            <div className="grid gap-2 py-3.5 sm:grid-cols-3 sm:items-center">
              <div>
                <p className="text-xs font-medium text-foreground">
                  Supabase Auth &amp; Database
                </p>
                <p className="text-[11px] text-muted-foreground">
                  Session &amp; profile lookup
                </p>
              </div>
              <div className="sm:col-span-2">
                <StatusIndicator state={supabaseState} label={supabaseLabel} />
              </div>
            </div>

            {/* AI Service */}
            <div className="grid gap-2 py-3.5 sm:grid-cols-3 sm:items-center">
              <div>
                <p className="text-xs font-medium text-foreground">
                  AI Embedding &amp; Chat Service
                </p>
                <p className="text-[11px] text-muted-foreground">
                  Backend Gemini integration
                </p>
              </div>
              <div className="sm:col-span-2">
                <StatusIndicator state={aiState} label={aiLabel} />
              </div>
            </div>
          </div>
        </section>

        {/* 3. Security & Session Information */}
        <section className="rounded-md border border-border bg-card">
          <div className="flex items-center gap-2 border-b border-border px-5 py-4">
            <ShieldCheck className="h-4 w-4 text-foreground" />
            <h2 className="text-sm font-semibold text-foreground">
              Security &amp; Session Information
            </h2>
          </div>
          <ul className="divide-y divide-border px-5 text-xs leading-relaxed text-muted-foreground">
            <li className="py-3.5">
              Authentication uses Supabase Auth with SSR-managed session cookies
              and route protection across workspace pages.
            </li>
            <li className="py-3.5">
              Every backend API request independently verifies your Bearer JWT
              before accessing documents, vector chunks, or conversations.
            </li>
            <li className="py-3.5">
              Uploaded PDFs reside in a private Storage bucket, and PostgreSQL
              Row Level Security restricts all records to{" "}
              <code className="rounded bg-secondary px-1 py-0.5 text-foreground">
                auth.uid() = user_id
              </code>
              .
            </li>
          </ul>
        </section>
      </div>
    </AppShell>
  );
}

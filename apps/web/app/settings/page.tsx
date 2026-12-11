"use client";

import { LogOut, RefreshCw, ShieldCheck, User } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { useAuth } from "@/components/providers/auth-provider";
import { Button } from "@/components/ui/button";

export default function SettingsPage() {
  const { user, profile, isLoading, refreshProfile, signOut } = useAuth();

  return (
    <AppShell
      title="Settings"
      subtitle="Account profile and security"
    >
      <div className="max-w-3xl space-y-8">
        <div>
          <h2 className="font-serif text-2xl tracking-tight text-foreground">
            Account &amp; Security
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Manage your authenticated Insighter profile and review workspace isolation.
          </p>
        </div>

        {/* Profile Section */}
        <section className="rounded-md border border-border bg-card">
          <div className="flex items-center justify-between border-b border-border px-5 py-4">
            <div className="flex items-center gap-2">
              <User className="h-4 w-4 text-foreground" />
              <h3 className="text-sm font-semibold text-foreground">
                Authenticated Profile
              </h3>
            </div>
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-foreground">
              <span className="h-1.5 w-1.5 rounded-full bg-[#111111]" />
              Verified
            </span>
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
              <span>Refresh from API</span>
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

        {/* Security Architecture Section */}
        <section className="rounded-md border border-border bg-card">
          <div className="flex items-center gap-2 border-b border-border px-5 py-4">
            <ShieldCheck className="h-4 w-4 text-foreground" />
            <h3 className="text-sm font-semibold text-foreground">
              Privacy &amp; Data Isolation
            </h3>
          </div>
          <ul className="divide-y divide-border px-5 text-xs leading-relaxed text-muted-foreground">
            <li className="py-3.5">
              Authentication uses Supabase Auth with SSR-managed session cookies and strict route protection.
            </li>
            <li className="py-3.5">
              Every API request independently verifies your Bearer JWT on the backend before accessing documents, vectors, or conversations.
            </li>
            <li className="py-3.5">
              Uploaded PDFs reside in a private Storage bucket, and PostgreSQL Row Level Security restricts all records to{" "}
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

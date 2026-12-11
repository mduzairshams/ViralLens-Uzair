"use client";

import { LogOut, RefreshCw, ShieldCheck, User } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { useAuth } from "@/components/providers/auth-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default function SettingsPage() {
  const { user, profile, isLoading, refreshProfile, signOut } = useAuth();

  return (
    <AppShell
      title="Settings"
      subtitle="Account profile and session security"
    >
      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="flex items-center gap-2">
                <User className="h-4 w-4 text-primary" />
                <span>Authenticated Profile</span>
              </CardTitle>
              <Badge variant="success">Verified</Badge>
            </div>
            <CardDescription>
              Profile data retrieved from the protected{" "}
              <code className="text-xs">/api/auth/me</code> endpoint.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            {isLoading ? (
              <p className="text-muted-foreground">Loading profile...</p>
            ) : (
              <dl className="space-y-3">
                <div>
                  <dt className="text-xs font-medium text-muted-foreground">
                    Full Name
                  </dt>
                  <dd className="mt-0.5 font-medium text-foreground">
                    {profile?.fullName || "Not provided"}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-muted-foreground">
                    Email Address
                  </dt>
                  <dd className="mt-0.5 font-medium text-foreground">
                    {profile?.email || user?.email || "Unavailable"}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-muted-foreground">
                    User ID
                  </dt>
                  <dd className="mt-0.5 break-all font-mono text-xs text-muted-foreground">
                    {profile?.id || user?.id || "Unavailable"}
                  </dd>
                </div>
              </dl>
            )}

            <div className="flex flex-wrap gap-2 pt-2">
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
                variant="destructive"
                size="sm"
                onClick={() => void signOut()}
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Sign out</span>
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-primary" />
              <span>Security Architecture</span>
            </CardTitle>
            <CardDescription>
              Phase 1 Supabase Auth &amp; Row Level Security status.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5 text-xs leading-relaxed text-muted-foreground">
            <p>
              • Frontend authentication uses Supabase Auth with the public anon
              key and HTTP-only/SSR-managed session cookies.
            </p>
            <p>
              • Express API endpoints verify your Bearer JWT independently on
              every request using the backend service-role client.
            </p>
            <p>
              • PostgreSQL Row Level Security (RLS) restricts profile reads and
              updates strictly to <code className="text-foreground">auth.uid() = id</code>.
            </p>
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}

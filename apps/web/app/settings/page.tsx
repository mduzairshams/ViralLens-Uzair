import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Settings } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "Settings",
};

export default function SettingsPage() {
  return (
    <AppShell
      title="Settings"
      subtitle="Workspace preferences and environment configuration"
    >
      <EmptyState
        icon={Settings}
        title="Workspace settings coming soon"
        description="Authentication, profile management, and model configuration will be added in future phases."
        action={
          <Link href="/">
            <Button variant="outline">
              <ArrowLeft className="h-4 w-4" />
              <span>Back to Overview</span>
            </Button>
          </Link>
        }
      />
    </AppShell>
  );
}

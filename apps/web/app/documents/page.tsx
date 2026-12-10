import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, FileText } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "My Documents",
};

export default function DocumentsPage() {
  return (
    <AppShell
      title="My Documents"
      subtitle="Manage uploaded PDF files and indexing status"
    >
      <EmptyState
        icon={FileText}
        title="No documents available"
        description="PDF upload, storage, and vector indexing are not yet implemented in Phase 0. Your uploaded documents will appear here in upcoming phases."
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

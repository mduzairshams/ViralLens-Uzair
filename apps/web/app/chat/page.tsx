import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, MessageSquareText } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "Chat",
};

export default function ChatPage() {
  return (
    <AppShell
      title="Chat"
      subtitle="Ask questions grounded in your uploaded documents"
    >
      <EmptyState
        icon={MessageSquareText}
        title="Document chat is not yet enabled"
        description="Retrieval-Augmented Generation (RAG) and Gemini-powered Q&A will be implemented in future phases once document ingestion and vector search are in place."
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

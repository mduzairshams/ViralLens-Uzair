import * as React from "react";
import type { Metadata } from "next";
import { GeometricLoader } from "@/components/brand/geometric-loader";
import { ChatWorkspace } from "@/components/chat/chat-workspace";
import { AppShell } from "@/components/layout/app-shell";

export const metadata: Metadata = {
  title: "Chat",
};

export default function ChatPage() {
  return (
    <AppShell
      title="Chat"
      subtitle="Ask questions grounded in your uploaded documents"
    >
      <React.Suspense
        fallback={
          <div className="flex items-center justify-center rounded-md border border-border bg-card py-16">
            <GeometricLoader label="Loading research workspace..." />
          </div>
        }
      >
        <ChatWorkspace />
      </React.Suspense>
    </AppShell>
  );
}

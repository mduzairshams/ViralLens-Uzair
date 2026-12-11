import type { Metadata } from "next";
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
      <ChatWorkspace />
    </AppShell>
  );
}

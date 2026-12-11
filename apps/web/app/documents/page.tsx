import type { Metadata } from "next";
import { AppShell } from "@/components/layout/app-shell";
import { DocumentsManager } from "@/components/documents/documents-manager";

export const metadata: Metadata = {
  title: "My Documents",
};

export default function DocumentsPage() {
  return (
    <AppShell
      title="My Documents"
      subtitle="Upload and manage your private PDF files"
    >
      <DocumentsManager />
    </AppShell>
  );
}

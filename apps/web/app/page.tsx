import type { Metadata } from "next";
import { DashboardOverview } from "@/components/dashboard/dashboard-overview";
import { AppShell } from "@/components/layout/app-shell";

export const metadata: Metadata = {
  title: "Overview",
};

export default function HomePage() {
  return (
    <AppShell
      title="Overview"
      subtitle="Document intelligence workspace and system status"
    >
      <DashboardOverview />
    </AppShell>
  );
}

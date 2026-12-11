"use client";

import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useHealthCheck } from "@/hooks/use-health-check";
import { cn } from "@/lib/utils";

export function ApiStatusBadge() {
  const { status, data, error, refresh } = useHealthCheck();

  const statusConfig = {
    checking: {
      label: "Checking",
      dotClass: "border border-[#737373] bg-transparent animate-pulse",
      title: "Checking backend connectivity...",
    },
    connected: {
      label: "API Connected",
      dotClass: "bg-[#111111]",
      title: data
        ? `${data.message} (${new Date(data.timestamp).toLocaleTimeString()})`
        : "Backend API is running",
    },
    offline: {
      label: "API Offline",
      dotClass: "border-[1.5px] border-[#111111] bg-transparent",
      title: error || "Backend API is unreachable",
    },
  }[status];

  return (
    <div
      className="inline-flex items-center gap-1.5 rounded border border-border bg-card px-2 py-1 text-[11px] font-medium text-foreground"
      title={statusConfig.title}
    >
      <span
        className={cn("h-1.5 w-1.5 rounded-full", statusConfig.dotClass)}
        aria-hidden="true"
      />
      <span className="hidden sm:inline">{statusConfig.label}</span>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        onClick={() => void refresh()}
        disabled={status === "checking"}
        aria-label="Refresh backend connection status"
        className="h-5 w-5 text-muted-foreground hover:text-foreground"
      >
        <RefreshCw
          className={cn("h-3 w-3", status === "checking" && "animate-spin")}
        />
      </Button>
    </div>
  );
}

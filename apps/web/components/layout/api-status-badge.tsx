"use client";

import { RefreshCw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useHealthCheck } from "@/hooks/use-health-check";
import { cn } from "@/lib/utils";

export function ApiStatusBadge() {
  const { status, data, error, refresh } = useHealthCheck();

  const statusConfig = {
    checking: {
      label: "Checking API",
      variant: "warning" as const,
      dotClass: "bg-amber-500 animate-pulse",
      title: "Checking backend connectivity...",
    },
    connected: {
      label: "API Connected",
      variant: "success" as const,
      dotClass: "bg-emerald-500",
      title: data
        ? `${data.message} (${new Date(data.timestamp).toLocaleTimeString()})`
        : "Backend API is running",
    },
    offline: {
      label: "API Offline",
      variant: "destructive" as const,
      dotClass: "bg-rose-500",
      title: error || "Backend API is unreachable",
    },
  }[status];

  return (
    <div className="flex items-center gap-1.5" title={statusConfig.title}>
      <Badge variant={statusConfig.variant} className="py-1 pl-2 pr-2.5">
        <span
          className={cn("h-2 w-2 rounded-full", statusConfig.dotClass)}
          aria-hidden="true"
        />
        <span>{statusConfig.label}</span>
      </Badge>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        onClick={() => void refresh()}
        disabled={status === "checking"}
        aria-label="Refresh backend connection status"
        className="h-7 w-7 text-muted-foreground hover:text-foreground"
      >
        <RefreshCw
          className={cn("h-3.5 w-3.5", status === "checking" && "animate-spin")}
        />
      </Button>
    </div>
  );
}

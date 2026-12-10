"use client";

import { useCallback, useEffect, useState } from "react";
import type { HealthCheckResponse } from "@virallens/shared";
import { checkApiHealth } from "@/lib/api";

export type HealthStatus = "checking" | "connected" | "offline";

export interface UseHealthCheckResult {
  status: HealthStatus;
  data: HealthCheckResponse | null;
  error: string | null;
  lastCheckedAt: string | null;
  refresh: () => Promise<void>;
}

export function useHealthCheck(): UseHealthCheckResult {
  const [status, setStatus] = useState<HealthStatus>("checking");
  const [data, setData] = useState<HealthCheckResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [lastCheckedAt, setLastCheckedAt] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setStatus("checking");
    try {
      const response = await checkApiHealth();
      setData(response);
      setError(null);
      setStatus(response.success ? "connected" : "offline");
    } catch (err) {
      setData(null);
      setError(
        err instanceof Error ? err.message : "Backend API is unreachable"
      );
      setStatus("offline");
    } finally {
      setLastCheckedAt(new Date().toISOString());
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return {
    status,
    data,
    error,
    lastCheckedAt,
    refresh,
  };
}

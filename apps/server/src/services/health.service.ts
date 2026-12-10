import type { HealthCheckResponse } from "@virallens/shared";

export function getHealthStatus(): HealthCheckResponse {
  return {
    success: true,
    message: "ViralLens API is running",
    timestamp: new Date().toISOString(),
  };
}

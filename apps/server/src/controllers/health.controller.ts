import type { Request, Response } from "express";
import { getHealthStatus } from "../services/health.service";

export function healthCheckController(_req: Request, res: Response): void {
  const payload = getHealthStatus();
  res.status(200).json(payload);
}

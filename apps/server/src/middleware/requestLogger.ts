import type { NextFunction, Request, Response } from "express";

export function requestLogger(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const startTime = process.hrtime.bigint();

  res.on("finish", () => {
    const durationMs = Number(process.hrtime.bigint() - startTime) / 1_000_000;
    const timestamp = new Date().toISOString();
    // Log only path without query string to avoid leaking tokens/params.
    const safePath = req.originalUrl.split("?")[0];
    console.info(
      `[${timestamp}] ${req.method} ${safePath} ${res.statusCode} - ${durationMs.toFixed(1)}ms`
    );
  });

  next();
}

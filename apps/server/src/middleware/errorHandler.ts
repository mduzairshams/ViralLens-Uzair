import type { NextFunction, Request, Response } from "express";
import type { ApiErrorResponse } from "@virallens/shared";
import { env } from "../config/env";
import { AppError } from "../utils/AppError";

export function errorHandler(
  err: Error,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  const isJsonSyntaxError =
    err instanceof SyntaxError &&
    "status" in err &&
    (err as { status?: unknown }).status === 400;

  const isAppError = err instanceof AppError;
  const statusCode = isJsonSyntaxError
    ? 400
    : isAppError
      ? err.statusCode
      : 500;
  const code = isJsonSyntaxError
    ? "INVALID_JSON"
    : isAppError
      ? err.code
      : "INTERNAL_SERVER_ERROR";

  const message = isJsonSyntaxError
    ? "Malformed JSON request body."
    : isAppError || env.nodeEnv !== "production"
      ? err.message
      : "An unexpected error occurred";

  if (!isAppError || statusCode >= 500) {
    console.error("[ServerError]", {
      name: err.name,
      message: err.message,
      code,
      ...(env.nodeEnv !== "production" ? { stack: err.stack } : {}),
    });
  }

  const response: ApiErrorResponse = {
    success: false,
    message,
    code,
    timestamp: new Date().toISOString(),
  };

  res.status(statusCode).json(response);
}

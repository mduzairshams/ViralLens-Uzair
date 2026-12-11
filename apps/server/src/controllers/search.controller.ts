import type { NextFunction, Request, Response } from "express";
import type { SemanticSearchResponse } from "@virallens/shared";
import {
  DEFAULT_SEARCH_LIMIT,
  MAX_SEARCH_LIMIT,
  MAX_SEARCH_QUERY_LENGTH,
  searchUserDocuments,
} from "../services/semanticSearch.service";
import { AppError } from "../utils/AppError";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function semanticSearchController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError("Authentication required", 401, "UNAUTHORIZED");
    }

    const body = req.body as Record<string, unknown> | null | undefined;
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      throw new AppError(
        "Request body must be a JSON object.",
        400,
        "INVALID_REQUEST_BODY"
      );
    }

    const rawQuery = body.query;
    if (typeof rawQuery !== "string" || rawQuery.trim().length === 0) {
      throw new AppError(
        "A non-empty search query is required.",
        400,
        "INVALID_SEARCH_QUERY"
      );
    }

    if (rawQuery.trim().length > MAX_SEARCH_QUERY_LENGTH) {
      throw new AppError(
        `Search query must be at most ${MAX_SEARCH_QUERY_LENGTH} characters.`,
        400,
        "INVALID_SEARCH_QUERY"
      );
    }

    let documentId: string | undefined;
    if (body.documentId !== undefined && body.documentId !== null) {
      if (
        typeof body.documentId !== "string" ||
        !UUID_PATTERN.test(body.documentId)
      ) {
        throw new AppError(
          "documentId must be a valid UUID.",
          400,
          "INVALID_DOCUMENT_ID"
        );
      }
      documentId = body.documentId;
    }

    let limit = DEFAULT_SEARCH_LIMIT;
    if (body.limit !== undefined && body.limit !== null) {
      if (
        typeof body.limit !== "number" ||
        !Number.isInteger(body.limit) ||
        body.limit < 1 ||
        body.limit > MAX_SEARCH_LIMIT
      ) {
        throw new AppError(
          `limit must be an integer between 1 and ${MAX_SEARCH_LIMIT}.`,
          400,
          "INVALID_SEARCH_LIMIT"
        );
      }
      limit = body.limit;
    }

    const result = await searchUserDocuments({
      userId: req.user.id,
      query: rawQuery,
      documentId,
      limit,
    });

    const payload: SemanticSearchResponse = {
      success: true,
      ...result,
    };

    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
}

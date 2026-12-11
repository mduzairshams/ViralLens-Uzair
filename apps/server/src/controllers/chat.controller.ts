import type { NextFunction, Request, Response } from "express";
import type {
  ChatResponse,
  ConversationDetailResponse,
  ConversationListResponse,
  DeleteConversationResponse,
} from "@virallens/shared";
import {
  MAX_CHAT_MESSAGE_LENGTH,
  deleteUserConversation,
  getUserConversationDetail,
  listUserConversations,
  sendChatMessage,
} from "../services/chat.service";
import { AppError } from "../utils/AppError";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function postChatController(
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

    const rawMessage = body.message;
    if (typeof rawMessage !== "string" || rawMessage.trim().length === 0) {
      throw new AppError(
        "A non-empty message is required.",
        400,
        "INVALID_CHAT_MESSAGE"
      );
    }
    if (rawMessage.trim().length > MAX_CHAT_MESSAGE_LENGTH) {
      throw new AppError(
        `Message must be at most ${MAX_CHAT_MESSAGE_LENGTH} characters.`,
        400,
        "INVALID_CHAT_MESSAGE"
      );
    }

    let conversationId: string | undefined;
    if (body.conversationId !== undefined && body.conversationId !== null) {
      if (
        typeof body.conversationId !== "string" ||
        !UUID_PATTERN.test(body.conversationId)
      ) {
        throw new AppError(
          "conversationId must be a valid UUID.",
          400,
          "INVALID_CONVERSATION_ID"
        );
      }
      conversationId = body.conversationId;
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

    const result = await sendChatMessage({
      userId: req.user.id,
      message: rawMessage,
      conversationId,
      documentId,
    });

    const payload: ChatResponse = {
      success: true,
      ...result,
    };

    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
}

export async function listConversationsController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError("Authentication required", 401, "UNAUTHORIZED");
    }

    const conversations = await listUserConversations(req.user.id);
    const payload: ConversationListResponse = {
      success: true,
      conversations,
    };

    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
}

export async function getConversationController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError("Authentication required", 401, "UNAUTHORIZED");
    }

    const conversationId = req.params.id;
    if (
      typeof conversationId !== "string" ||
      !UUID_PATTERN.test(conversationId)
    ) {
      throw new AppError(
        "Conversation not found",
        404,
        "CONVERSATION_NOT_FOUND"
      );
    }

    const detail = await getUserConversationDetail(req.user.id, conversationId);
    const payload: ConversationDetailResponse = {
      success: true,
      ...detail,
    };

    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
}

export async function deleteConversationController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError("Authentication required", 401, "UNAUTHORIZED");
    }

    const conversationId = req.params.id;
    if (
      typeof conversationId !== "string" ||
      !UUID_PATTERN.test(conversationId)
    ) {
      throw new AppError(
        "Conversation not found",
        404,
        "CONVERSATION_NOT_FOUND"
      );
    }

    await deleteUserConversation(req.user.id, conversationId);
    const payload: DeleteConversationResponse = {
      success: true,
      message: "Conversation deleted",
    };

    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
}

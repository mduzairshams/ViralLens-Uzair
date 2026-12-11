import { Router } from "express";
import { env } from "../config/env";
import { postChatController } from "../controllers/chat.controller";
import { createRateLimiter } from "../middleware/rateLimiter";
import { requireAuth } from "../middleware/requireAuth";

const chatRouter = Router();

chatRouter.use(requireAuth);
if (env.nodeEnv !== "test") {
  chatRouter.use(
    createRateLimiter({ windowMs: 60_000, maxRequests: 30, keyPrefix: "chat" })
  );
}
chatRouter.post("/", postChatController);

export { chatRouter };

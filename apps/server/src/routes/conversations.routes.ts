import { Router } from "express";
import {
  deleteConversationController,
  getConversationController,
  listConversationsController,
} from "../controllers/chat.controller";
import { requireAuth } from "../middleware/requireAuth";

const conversationsRouter = Router();

conversationsRouter.use(requireAuth);
conversationsRouter.get("/", listConversationsController);
conversationsRouter.get("/:id", getConversationController);
conversationsRouter.delete("/:id", deleteConversationController);

export { conversationsRouter };

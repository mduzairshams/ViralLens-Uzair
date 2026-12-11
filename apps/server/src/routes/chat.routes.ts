import { Router } from "express";
import { postChatController } from "../controllers/chat.controller";
import { requireAuth } from "../middleware/requireAuth";

const chatRouter = Router();

chatRouter.use(requireAuth);
chatRouter.post("/", postChatController);

export { chatRouter };

import { Router } from "express";
import { authRouter } from "./auth.routes";
import { chatRouter } from "./chat.routes";
import { conversationsRouter } from "./conversations.routes";
import { documentsRouter } from "./documents.routes";
import { healthRouter } from "./health.routes";
import { searchRouter } from "./search.routes";

const apiRouter = Router();

apiRouter.use("/health", healthRouter);
apiRouter.use("/auth", authRouter);
apiRouter.use("/documents", documentsRouter);
apiRouter.use("/search", searchRouter);
apiRouter.use("/chat", chatRouter);
apiRouter.use("/conversations", conversationsRouter);

export { apiRouter };

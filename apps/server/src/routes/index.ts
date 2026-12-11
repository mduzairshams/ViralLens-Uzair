import { Router } from "express";
import { authRouter } from "./auth.routes";
import { documentsRouter } from "./documents.routes";
import { healthRouter } from "./health.routes";
import { searchRouter } from "./search.routes";

const apiRouter = Router();

apiRouter.use("/health", healthRouter);
apiRouter.use("/auth", authRouter);
apiRouter.use("/documents", documentsRouter);
apiRouter.use("/search", searchRouter);

export { apiRouter };

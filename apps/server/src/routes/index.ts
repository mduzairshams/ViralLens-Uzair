import { Router } from "express";
import { authRouter } from "./auth.routes";
import { documentsRouter } from "./documents.routes";
import { healthRouter } from "./health.routes";

const apiRouter = Router();

apiRouter.use("/health", healthRouter);
apiRouter.use("/auth", authRouter);
apiRouter.use("/documents", documentsRouter);

export { apiRouter };

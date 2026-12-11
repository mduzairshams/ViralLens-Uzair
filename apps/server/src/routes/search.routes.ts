import { Router } from "express";
import { env } from "../config/env";
import { semanticSearchController } from "../controllers/search.controller";
import { createRateLimiter } from "../middleware/rateLimiter";
import { requireAuth } from "../middleware/requireAuth";

const searchRouter = Router();

searchRouter.use(requireAuth);
if (env.nodeEnv !== "test") {
  searchRouter.use(
    createRateLimiter({ windowMs: 60_000, maxRequests: 30, keyPrefix: "search" })
  );
}
searchRouter.post("/semantic", semanticSearchController);

export { searchRouter };

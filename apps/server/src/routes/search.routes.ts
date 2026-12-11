import { Router } from "express";
import { semanticSearchController } from "../controllers/search.controller";
import { requireAuth } from "../middleware/requireAuth";

const searchRouter = Router();

searchRouter.use(requireAuth);
searchRouter.post("/semantic", semanticSearchController);

export { searchRouter };

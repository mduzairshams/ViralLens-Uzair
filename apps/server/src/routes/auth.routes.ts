import { Router } from "express";
import { getMeController } from "../controllers/auth.controller";
import { requireAuth } from "../middleware/requireAuth";

const authRouter = Router();

authRouter.get("/me", requireAuth, getMeController);

export { authRouter };

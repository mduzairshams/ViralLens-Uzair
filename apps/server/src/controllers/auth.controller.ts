import type { NextFunction, Request, Response } from "express";
import type { AuthMeResponse } from "@virallens/shared";
import { getSafeUserProfile } from "../services/auth.service";
import { AppError } from "../utils/AppError";

export async function getMeController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError("Authentication required", 401, "UNAUTHORIZED");
    }

    const user = await getSafeUserProfile(req.user.id);
    const payload: AuthMeResponse = {
      success: true,
      user,
    };

    res.status(200).json(payload);
  } catch (err) {
    next(err);
  }
}

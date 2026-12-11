import type { NextFunction, Request, Response } from "express";
import { getSupabaseAdmin } from "../config/supabase";
import { AppError } from "../utils/AppError";

/**
 * Verifies the Bearer JWT in the Authorization header against Supabase Auth.
 * Attaches a typed req.user object on success; rejects with 401 on failure.
 */
export async function requireAuth(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      throw new AppError(
        "Authorization Bearer token is required",
        401,
        "UNAUTHORIZED"
      );
    }

    const token = authHeader.slice("Bearer ".length).trim();
    if (!token) {
      throw new AppError(
        "Authorization Bearer token is empty",
        401,
        "UNAUTHORIZED"
      );
    }

    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase.auth.getUser(token);

    if (error || !data.user) {
      throw new AppError(
        "Invalid or expired authentication token",
        401,
        "INVALID_TOKEN"
      );
    }

    req.user = {
      id: data.user.id,
      email: data.user.email ?? "",
      role: data.user.role,
    };

    next();
  } catch (err) {
    next(err);
  }
}

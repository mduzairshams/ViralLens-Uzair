import type { NextFunction, Request, Response } from "express";
import { AppError } from "../utils/AppError";

export interface RateLimiterOptions {
  windowMs: number;
  maxRequests: number;
  keyPrefix?: string;
}

interface RateLimitBucket {
  count: number;
  resetAt: number;
}

/**
 * Creates a lightweight fixed-window rate limiter keyed by authenticated user ID
 * (when available) or client IP address.
 */
export function createRateLimiter(options: RateLimiterOptions) {
  const { windowMs, maxRequests, keyPrefix = "rl" } = options;
  const buckets = new Map<string, RateLimitBucket>();

  return function rateLimitMiddleware(
    req: Request,
    res: Response,
    next: NextFunction
  ): void {
    const now = Date.now();
    const identity = req.user?.id || req.ip || "unknown";
    const key = `${keyPrefix}:${identity}`;

    // Prune expired buckets opportunistically to keep memory bounded
    if (buckets.size > 5000) {
      for (const [entryKey, entry] of buckets) {
        if (entry.resetAt <= now) {
          buckets.delete(entryKey);
        }
      }
    }

    let bucket = buckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 0, resetAt: now + windowMs };
      buckets.set(key, bucket);
    }

    bucket.count += 1;
    const remaining = Math.max(0, maxRequests - bucket.count);
    const resetSeconds = Math.ceil((bucket.resetAt - now) / 1000);

    res.setHeader("X-RateLimit-Limit", String(maxRequests));
    res.setHeader("X-RateLimit-Remaining", String(remaining));
    res.setHeader("X-RateLimit-Reset", String(resetSeconds));

    if (bucket.count > maxRequests) {
      res.setHeader("Retry-After", String(Math.max(1, resetSeconds)));
      next(
        new AppError(
          "Too many requests. Please slow down and try again shortly.",
          429,
          "RATE_LIMIT_EXCEEDED"
        )
      );
      return;
    }

    next();
  };
}

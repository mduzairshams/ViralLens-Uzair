import assert from "node:assert/strict";
import http from "node:http";
import test from "node:test";
import type { Request, Response } from "express";
import { createApp } from "../src/app";
import { createRateLimiter } from "../src/middleware/rateLimiter";
import { AppError } from "../src/utils/AppError";

test("rate limiter enforces maxRequests and sets rate-limit headers", () => {
  const middleware = createRateLimiter({
    windowMs: 60_000,
    maxRequests: 2,
    keyPrefix: "test-rl",
  });

  const invoke = () => {
    const headers: Record<string, string> = {};
    let nextErr: unknown = null;
    const req = {
      user: { id: "user-1", email: "user@example.com" },
      ip: "127.0.0.1",
    } as unknown as Request;
    const res = {
      setHeader: (k: string, v: string) => {
        headers[k] = v;
      },
    } as unknown as Response;

    middleware(req, res, (err?: unknown) => {
      nextErr = err ?? null;
    });

    return { headers, nextErr };
  };

  const r1 = invoke();
  assert.equal(r1.nextErr, null);
  assert.equal(r1.headers["X-RateLimit-Remaining"], "1");

  const r2 = invoke();
  assert.equal(r2.nextErr, null);
  assert.equal(r2.headers["X-RateLimit-Remaining"], "0");

  const r3 = invoke();
  assert.ok(r3.nextErr instanceof AppError);
  assert.equal((r3.nextErr as AppError).statusCode, 429);
  assert.equal((r3.nextErr as AppError).code, "RATE_LIMIT_EXCEEDED");
  assert.ok(r3.headers["Retry-After"]);
});

test("express app sets security headers, rejects unauthenticated endpoints, and handles malformed JSON", async () => {
  const app = createApp();
  const server = http.createServer(app);

  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", resolve);
  });

  try {
    const address = server.address();
    assert.ok(address && typeof address === "object");
    const baseUrl = `http://127.0.0.1:${address.port}`;

    // 1. Public health + security headers
    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    assert.equal(healthRes.headers.get("x-content-type-options"), "nosniff");
    assert.equal(healthRes.headers.get("x-frame-options"), "DENY");
    assert.equal(healthRes.headers.get("x-powered-by"), null);

    // 2. Protected routes reject unauthenticated calls
    for (const [method, path] of [
      ["GET", "/api/auth/me"],
      ["GET", "/api/documents"],
      ["POST", "/api/search/semantic"],
      ["POST", "/api/chat"],
      ["GET", "/api/conversations"],
    ] as const) {
      const res = await fetch(`${baseUrl}${path}`, { method });
      assert.equal(res.status, 401, `expected 401 for ${method} ${path}`);
    }

    // 3. Malformed JSON returns 400 INVALID_JSON instead of 500
    const badJsonRes = await fetch(`${baseUrl}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{bad-json",
    });
    assert.equal(badJsonRes.status, 400);
    const badJsonBody = (await badJsonRes.json()) as { code?: string };
    assert.equal(badJsonBody.code, "INVALID_JSON");
  } finally {
    await new Promise<void>((resolve) => {
      server.close(() => resolve());
    });
  }
});

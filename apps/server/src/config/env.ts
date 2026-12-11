import dotenv from "dotenv";
import path from "node:path";

dotenv.config({ path: path.resolve(process.cwd(), ".env") });

interface EnvConfig {
  port: number;
  nodeEnv: "development" | "production" | "test";
  corsOrigins: string[];
  supabaseUrl: string;
  supabaseServiceRoleKey: string;
}

function parsePort(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 && parsed <= 65535
    ? parsed
    : fallback;
}

function parseNodeEnv(
  value: string | undefined
): "development" | "production" | "test" {
  if (value === "production" || value === "test") {
    return value;
  }
  return "development";
}

function parseCorsOrigins(value: string | undefined): string[] {
  const raw = value?.trim() || "http://localhost:3000";
  return raw
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
}

function isValidHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

function isLocalDevelopment(
  nodeEnv: "development" | "production" | "test"
): boolean {
  return nodeEnv !== "production";
}

export const env: EnvConfig = {
  port: parsePort(process.env.PORT, 5000),
  nodeEnv: parseNodeEnv(process.env.NODE_ENV),
  corsOrigins: parseCorsOrigins(process.env.CORS_ORIGIN),
  supabaseUrl: process.env.SUPABASE_URL?.trim() || "",
  supabaseServiceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || "",
};

/**
 * Validates required backend environment variables at startup.
 * Never logs secret values.
 */
export function validateEnv(): void {
  const issues: string[] = [];

  if (!env.supabaseUrl) {
    issues.push("SUPABASE_URL is missing");
  } else if (!isValidHttpUrl(env.supabaseUrl)) {
    issues.push("SUPABASE_URL must be a valid http(s) URL");
  }

  if (!env.supabaseServiceRoleKey) {
    issues.push("SUPABASE_SERVICE_ROLE_KEY is missing");
  }

  if (env.corsOrigins.length === 0) {
    issues.push("CORS_ORIGIN is missing");
  } else {
    for (const origin of env.corsOrigins) {
      if (origin === "*") {
        if (!isLocalDevelopment(env.nodeEnv)) {
          issues.push("CORS_ORIGIN must not use wildcard origin in production");
        }
      } else if (!isValidHttpUrl(origin)) {
        issues.push(`CORS_ORIGIN contains invalid URL: ${origin}`);
      }
    }
  }

  if (issues.length > 0) {
    throw new Error(
      `Invalid server environment configuration:\n - ${issues.join("\n - ")}\nCheck apps/server/.env against apps/server/.env.example.`
    );
  }
}

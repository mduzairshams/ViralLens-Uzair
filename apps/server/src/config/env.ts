import dotenv from "dotenv";
import path from "node:path";

dotenv.config({ path: path.resolve(process.cwd(), ".env") });

interface EnvConfig {
  port: number;
  nodeEnv: "development" | "production" | "test";
  corsOrigins: string[];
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

export const env: EnvConfig = {
  port: parsePort(process.env.PORT, 5000),
  nodeEnv: parseNodeEnv(process.env.NODE_ENV),
  corsOrigins: parseCorsOrigins(process.env.CORS_ORIGIN),
};

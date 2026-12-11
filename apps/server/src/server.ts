import { createApp } from "./app";
import { env, validateEnv } from "./config/env";

try {
  validateEnv();
} catch (error) {
  console.error(
    error instanceof Error ? error.message : "Environment validation failed"
  );
  process.exit(1);
}

const app = createApp();

const server = app.listen(env.port, () => {
  console.info(
    `ViralLens API server listening on http://localhost:${env.port} (${env.nodeEnv})`
  );
});

function shutdown(signal: string): void {
  console.info(`Received ${signal}. Shutting down ViralLens API server...`);
  server.close(() => {
    process.exit(0);
  });
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

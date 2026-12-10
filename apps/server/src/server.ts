import { createApp } from "./app";
import { env } from "./config/env";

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

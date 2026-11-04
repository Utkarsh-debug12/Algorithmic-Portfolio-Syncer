import { config } from "./config.js";
import { logger } from "./logger.js";
import { createApp } from "./app.js";
import { runMigrations } from "../scripts/migrate.js";
import { queueService } from "./services/queue.service.js";

try {
  runMigrations();
  logger.info("Database schema verified and up to date");

  queueService.start();
  logger.info("Queue service started and ready for jobs");

  const app = createApp();

  const server = app.listen(config.SERVER_PORT, config.SERVER_HOST, () => {
    logger.info(
      { host: config.SERVER_HOST, port: config.SERVER_PORT, env: config.NODE_ENV },
      "Algorithmic Portfolio Syncer server listening"
    );
  });

  const shutdown = () => {
    logger.info("Received termination signal, shutting down gracefully");
    server.close(() => {
      process.exit(0);
    });
  };

  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);
} catch (err) {
  logger.error({ err }, "Fatal error starting server");
  process.exit(1);
}

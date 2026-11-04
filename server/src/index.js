import { config } from "./config.js";
import { logger } from "./logger.js";
import { createApp } from "./app.js";
import { runMigrations } from "../scripts/migrate.js";
import { queueService } from "./services/queue.service.js";
import { closeDb } from "./repositories/db.js";

process.on("unhandledRejection", (reason) => {
  logger.error({ err: reason }, "Unhandled promise rejection");
});

process.on("uncaughtException", (err) => {
  logger.fatal({ err }, "Uncaught exception, shutting down");
  process.exit(1);
});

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

  const shutdown = (signal) => {
    logger.info({ signal }, "Received termination signal, shutting down gracefully");
    queueService.pause();

    const forceTimer = setTimeout(() => {
      logger.warn("Forcing server exit after timeout");
      closeDb();
      process.exit(1);
    }, 5000);
    forceTimer.unref();

    server.close(() => {
      clearTimeout(forceTimer);
      closeDb();
      logger.info("Server closed cleanly");
      process.exit(0);
    });
  };

  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));
} catch (err) {
  logger.fatal({ err }, "Fatal error starting server");
  process.exit(1);
}

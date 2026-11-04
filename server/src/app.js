import express from "express";
import { corsMiddleware } from "./middleware/cors.js";
import { authMiddleware } from "./middleware/auth.js";
import { errorHandler } from "./middleware/error-handler.js";
import { healthRouter } from "./routes/health.routes.js";
import { submissionsRouter } from "./routes/submissions.routes.js";
import { syncRouter } from "./routes/sync.routes.js";

export function createApp() {
  const app = express();

  // Basic CORS and body parsing
  app.use(corsMiddleware);
  app.use(express.json());

  // Public routes (no auth required)
  app.use("/api/v1", healthRouter);

  // Authenticated routes require X-APS-Secret
  app.use("/api/v1", authMiddleware);
  app.use("/api/v1", submissionsRouter);
  app.use("/api/v1", syncRouter);

  // Error handling middleware
  app.use(errorHandler);

  return app;
}

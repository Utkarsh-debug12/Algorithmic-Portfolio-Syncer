import { Router } from "express";
import {
  verifyGithub,
  retrySubmission,
  pauseQueue,
  resumeQueue,
} from "../controllers/sync.controller.js";

export const syncRouter = Router();

syncRouter.post("/github/verify", verifyGithub);
syncRouter.post(["/sync/:submissionId/retry", "/sync/:id/retry"], retrySubmission);
syncRouter.post("/sync/pause", pauseQueue);
syncRouter.post("/sync/resume", resumeQueue);

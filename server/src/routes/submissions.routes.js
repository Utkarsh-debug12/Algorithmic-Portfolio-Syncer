import { Router } from "express";
import {
  createSubmission,
  getRecentSubmissions,
  getSubmissionById,
} from "../controllers/submissions.controller.js";
import { validateBody } from "../middleware/validate.js";
import { submissionPayloadSchema } from "../schemas/submission.schema.js";

export const submissionsRouter = Router();

submissionsRouter.post("/submissions", validateBody(submissionPayloadSchema), createSubmission);

submissionsRouter.get("/submissions/recent", getRecentSubmissions);
submissionsRouter.get("/submissions/:id", getSubmissionById);

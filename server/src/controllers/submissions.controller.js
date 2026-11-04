import { ingestSubmission, getSubmission, getRecent } from "../services/ingest.service.js";

export function createSubmission(req, res, next) {
  try {
    const payload = req.validatedBody || req.body;
    const result = ingestSubmission(payload);

    if (result.status === "duplicate") {
      return res.status(200).json({
        status: "duplicate",
        existingSubmissionId: result.existingSubmissionId,
      });
    }

    return res.status(202).json({
      status: "queued",
      submissionId: result.submissionId,
      jobId: result.jobId,
    });
  } catch (err) {
    next(err);
  }
}

export function getRecentSubmissions(req, res, next) {
  try {
    const limit = req.query.limit ? Number(req.query.limit) : 10;
    const submissions = getRecent(limit);
    return res.status(200).json(submissions);
  } catch (err) {
    next(err);
  }
}

export function getSubmissionById(req, res, next) {
  try {
    const id = Number(req.params.id);
    const submission = getSubmission(id);
    return res.status(200).json(submission);
  } catch (err) {
    next(err);
  }
}

import { getDb } from "../repositories/db.js";
import { getSubmissionById, updateSubmissionStatus } from "../repositories/submissions.repo.js";
import { getJobBySubmissionId, updateJobStatus } from "../repositories/sync-jobs.repo.js";
import { queueService } from "../services/queue.service.js";
import { verifyAccess } from "../services/github.service.js";
import { AppError } from "../utils/errors.js";

export async function verifyGithub(req, res, next) {
  try {
    const result = await verifyAccess();
    return res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

export function retrySubmission(req, res, next) {
  try {
    const submissionId = Number(req.params.submissionId || req.params.id);
    const db = getDb();

    const submission = getSubmissionById(db, submissionId);
    if (!submission) {
      throw new AppError("SUBMISSION_NOT_FOUND", 404, `Submission ${submissionId} not found`);
    }

    if (submission.status === "synced") {
      throw new AppError(
        "ALREADY_SYNCED",
        409,
        `Submission ${submissionId} has already been synced`
      );
    }

    const job = getJobBySubmissionId(db, submissionId);
    if (!job) {
      throw new AppError("JOB_NOT_FOUND", 404, `Job for submission ${submissionId} not found`);
    }

    updateJobStatus(db, job.id, {
      status: "queued",
      errorCode: null,
      errorMessage: null,
      nextRunAt: null,
    });
    db.prepare("UPDATE sync_jobs SET attempts = 0 WHERE id = ?").run(job.id);
    updateSubmissionStatus(db, submissionId, "queued");

    queueService.enqueue(job.id, db);

    return res.status(202).json({
      status: "queued",
      submissionId,
      jobId: job.id,
    });
  } catch (err) {
    next(err);
  }
}

export function pauseQueue(req, res, next) {
  try {
    queueService.pause();
    return res.status(200).json({ paused: true });
  } catch (err) {
    next(err);
  }
}

export function resumeQueue(req, res, next) {
  try {
    queueService.resume();
    return res.status(200).json({ paused: false });
  } catch (err) {
    next(err);
  }
}

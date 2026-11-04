import { getDb } from "../repositories/db.js";
import { getJobById, updateJobStatus } from "../repositories/sync-jobs.repo.js";
import { updateSubmissionStatus } from "../repositories/submissions.repo.js";
import { runJob } from "./pipeline.service.js";
import { config } from "../config.js";
import { logger } from "../logger.js";

export class QueueService {
  constructor({ jobRunner = runJob, retryDelays = [2000, 8000, 30000] } = {}) {
    this.queue = [];
    this.isProcessing = false;
    this.paused = false;
    this.retryDelays = retryDelays;
    this.jobRunner = jobRunner;
    this.activeTimeouts = new Set();
  }

  start(db = getDb()) {
    // 1. Crash recovery: reset stuck 'running' jobs to 'queued'
    try {
      const resetStmt = db.prepare(`
        UPDATE sync_jobs
        SET status = 'queued', updated_at = (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
        WHERE status = 'running'
      `);
      const info = resetStmt.run();
      if (info.changes > 0) {
        logger.info({ count: info.changes }, "Reset abandoned running jobs to queued on startup");
      }
    } catch (err) {
      logger.error({ err }, "Error recovering running jobs on startup");
    }

    // 2. Load pending queued jobs into the queue, honoring next_run_at
    try {
      const queuedJobs = db
        .prepare("SELECT id, next_run_at FROM sync_jobs WHERE status = 'queued' ORDER BY id ASC")
        .all();
      for (const row of queuedJobs) {
        if (row.next_run_at) {
          const delay = Math.max(0, new Date(row.next_run_at).getTime() - Date.now());
          if (delay > 0) {
            const timerId = setTimeout(() => {
              this.activeTimeouts.delete(timerId);
              this.enqueue(row.id, db);
            }, delay);
            this.activeTimeouts.add(timerId);
            continue;
          }
        }
        this.enqueue(row.id, db);
      }
    } catch (err) {
      logger.error({ err }, "Error loading pending queued jobs");
    }
  }

  enqueue(jobId, db = getDb()) {
    if (!this.queue.includes(jobId)) {
      this.queue.push(jobId);
      logger.info({ jobId, queueLength: this.queue.length }, "Job enqueued in FIFO worker");
    }
    this.processNext(db);
  }

  pause() {
    this.paused = true;
    logger.info("Sync queue paused");
  }

  resume(db = getDb()) {
    this.paused = false;
    logger.info("Sync queue resumed");
    this.processNext(db);
  }

  isPaused() {
    return this.paused;
  }

  clear() {
    this.queue = [];
    for (const timerId of this.activeTimeouts) {
      clearTimeout(timerId);
    }
    this.activeTimeouts.clear();
  }

  async processNext(db = getDb()) {
    if (this.isProcessing || this.paused || this.queue.length === 0) {
      return;
    }

    this.isProcessing = true;
    const jobId = this.queue.shift();

    try {
      const job = getJobById(db, jobId);

      if (!job || job.status === "succeeded") {
        this.isProcessing = false;
        return this.processNext(db);
      }

      await this.jobRunner(jobId, { db });
    } catch (err) {
      logger.error({ err, jobId }, "Error processing queued job");
      await this.handleJobError(jobId, err, db);
    } finally {
      this.isProcessing = false;
      this.processNext(db);
    }
  }

  async handleJobError(jobId, err, db = getDb()) {
    const job = getJobById(db, jobId);
    if (!job) return;

    const nonRetryableCodes = new Set(["GITHUB_AUTH", "GITHUB_REPO_NOT_FOUND"]);
    const hasRetryAfter = Boolean(err.retryAfter);
    const isFatal =
      !hasRetryAfter && (nonRetryableCodes.has(err.code) || err.code === "GITHUB_FORBIDDEN");

    if (isFatal || job.attempts >= config.SYNC_MAX_ATTEMPTS) {
      logger.warn(
        { jobId, attempts: job.attempts, code: err.code },
        "Job marked permanently failed"
      );
      updateJobStatus(db, jobId, {
        status: "failed",
        errorCode: err.code || "FAILED",
        errorMessage: err.message,
        nextRunAt: null,
      });
      updateSubmissionStatus(db, job.submission_id, "failed");
      return;
    }

    // Determine backoff delay
    let delayMs;
    if (err.retryAfter) {
      delayMs = err.retryAfter * 1000;
    } else {
      const delayIndex = Math.min(job.attempts - 1, this.retryDelays.length - 1);
      delayMs = this.retryDelays[Math.max(0, delayIndex)];
    }

    const nextRunAt = new Date(Date.now() + delayMs).toISOString();

    logger.info(
      { jobId, attempts: job.attempts, retryInMs: delayMs, nextRunAt },
      "Scheduling job retry"
    );

    updateJobStatus(db, jobId, {
      status: "queued",
      errorCode: err.code || "RETRY",
      errorMessage: err.message,
      nextRunAt,
    });
    updateSubmissionStatus(db, job.submission_id, "queued");

    const timerId = setTimeout(() => {
      this.activeTimeouts.delete(timerId);
      this.enqueue(jobId, db);
    }, delayMs);
    this.activeTimeouts.add(timerId);
  }
}

export const queueService = new QueueService();

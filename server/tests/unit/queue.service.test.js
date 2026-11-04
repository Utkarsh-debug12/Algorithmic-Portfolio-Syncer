import { test, describe, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import Database from "better-sqlite3";
import { runMigrations } from "../../scripts/migrate.js";
import { QueueService } from "../../src/services/queue.service.js";
import {
  createSyncJob,
  getJobById,
  updateJobStatus,
} from "../../src/repositories/sync-jobs.repo.js";
import {
  insertSubmission,
  upsertProblem,
  getSubmissionById,
} from "../../src/repositories/submissions.repo.js";
import { AppError } from "../../src/utils/errors.js";

describe("Queue Service", () => {
  let db;
  let submissionId;

  beforeEach(() => {
    db = new Database(":memory:");
    runMigrations(db);

    const problemId = upsertProblem(db, {
      platform: "leetcode",
      problemKey: "1",
      slug: "two-sum",
      title: "Two Sum",
      url: "https://leetcode.com/problems/two-sum/",
      tagsJson: "[]",
    });

    submissionId = insertSubmission(db, {
      problemId,
      platform: "leetcode",
      platformSubmissionId: "sub-123",
      language: "cpp",
      codeHash: "hash123",
      codeRaw: "int main() {}",
      submittedAt: new Date().toISOString(),
    });
  });

  afterEach(() => {
    db.close();
  });

  test("processes jobs sequentially in FIFO order", async () => {
    const executed = [];
    const queue = new QueueService({
      jobRunner: async (jobId) => {
        executed.push(jobId);
        updateJobStatus(db, jobId, { status: "succeeded" });
      },
    });

    const job1 = createSyncJob(db, { submissionId });
    const job2 = createSyncJob(db, { submissionId });
    const job3 = createSyncJob(db, { submissionId });

    queue.enqueue(job1, db);
    queue.enqueue(job2, db);
    queue.enqueue(job3, db);

    // Wait microtask tick for async runner to finish
    await new Promise((resolve) => setTimeout(resolve, 50));

    assert.deepEqual(executed, [job1, job2, job3]);
    queue.clear();
  });

  test("pausing stops processing until resumed", async () => {
    const executed = [];
    const queue = new QueueService({
      jobRunner: async (jobId) => {
        executed.push(jobId);
        updateJobStatus(db, jobId, { status: "succeeded" });
      },
    });

    queue.pause();
    assert.equal(queue.isPaused(), true);

    const job1 = createSyncJob(db, { submissionId });
    queue.enqueue(job1, db);

    await new Promise((resolve) => setTimeout(resolve, 30));
    assert.equal(executed.length, 0);

    queue.resume(db);
    assert.equal(queue.isPaused(), false);

    await new Promise((resolve) => setTimeout(resolve, 50));
    assert.deepEqual(executed, [job1]);
    queue.clear();
  });

  test("schedules retry with backoff on retryable error", async () => {
    let callCount = 0;
    const queue = new QueueService({
      retryDelays: [10, 20, 30],
      jobRunner: async (jobId) => {
        callCount++;
        db.prepare("UPDATE sync_jobs SET attempts = attempts + 1 WHERE id = ?").run(jobId);
        if (callCount === 1) {
          const networkErr = new Error("ETIMEDOUT");
          networkErr.code = "ETIMEDOUT";
          throw networkErr;
        }
        updateJobStatus(db, jobId, { status: "succeeded" });
      },
    });

    const job1 = createSyncJob(db, { submissionId });
    queue.enqueue(job1, db);

    // After first attempt fails, it should be scheduled for retry
    await new Promise((resolve) => setTimeout(resolve, 5));
    const jobAfterFail = getJobById(db, job1);
    assert.equal(jobAfterFail.status, "queued");
    assert.ok(jobAfterFail.next_run_at);

    // Wait for the 10ms retry delay to fire and succeed
    await new Promise((resolve) => setTimeout(resolve, 40));
    const jobAfterRetry = getJobById(db, job1);
    assert.equal(jobAfterRetry.status, "succeeded");
    assert.equal(callCount, 2);
    queue.clear();
  });

  test("marks job permanently failed on non-retryable error (GITHUB_AUTH)", async () => {
    const queue = new QueueService({
      jobRunner: async (jobId) => {
        db.prepare("UPDATE sync_jobs SET attempts = attempts + 1 WHERE id = ?").run(jobId);
        throw new AppError("GITHUB_AUTH", 401, "Bad credentials");
      },
    });

    const job1 = createSyncJob(db, { submissionId });
    queue.enqueue(job1, db);

    await new Promise((resolve) => setTimeout(resolve, 30));

    const failedJob = getJobById(db, job1);
    assert.equal(failedJob.status, "failed");
    assert.equal(failedJob.error_code, "GITHUB_AUTH");

    const failedSub = getSubmissionById(db, submissionId);
    assert.equal(failedSub.status, "failed");
    queue.clear();
  });

  test("recovers abandoned running jobs to queued on startup", () => {
    const job1 = createSyncJob(db, { submissionId, status: "running" });

    const queue = new QueueService({ jobRunner: async () => {} });
    queue.pause(); // keep paused so it doesn't process immediately

    queue.start(db);

    const recoveredJob = getJobById(db, job1);
    assert.equal(recoveredJob.status, "queued");
    queue.clear();
  });
});

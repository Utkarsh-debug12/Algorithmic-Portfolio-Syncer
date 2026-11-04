import { test, describe, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import request from "supertest";
import Database from "better-sqlite3";
import { createApp } from "../../src/app.js";
import { runMigrations } from "../../scripts/migrate.js";
import { closeDb, getDb, setDb } from "../../src/repositories/db.js";
import { config } from "../../src/config.js";
import { queueService } from "../../src/services/queue.service.js";
import { runJob } from "../../src/services/pipeline.service.js";
import { getJobById, updateJobStatus } from "../../src/repositories/sync-jobs.repo.js";
import { getSubmissionById } from "../../src/repositories/submissions.repo.js";

describe("Sync Pipeline and Routes Integration", () => {
  let app;
  let testDb;
  let leetcodePayload;

  before(() => {
    queueService.pause();
    queueService.clear();

    testDb = new Database(":memory:");
    runMigrations(testDb);
    setDb(testDb);

    app = createApp();

    leetcodePayload = JSON.parse(
      fs.readFileSync(
        path.resolve(import.meta.dirname, "../fixtures/leetcode-accepted.json"),
        "utf-8"
      )
    );
  });

  beforeEach(() => {
    testDb.prepare("DELETE FROM sync_jobs").run();
    testDb.prepare("DELETE FROM submissions").run();
    testDb.prepare("DELETE FROM problems").run();
  });

  after(() => {
    queueService.clear();
    queueService.resume();
    closeDb();
  });

  describe("API Endpoints", () => {
    test("POST /api/v1/github/verify requires secret auth", async () => {
      const res = await request(app).post("/api/v1/github/verify");
      assert.equal(res.status, 401);
    });

    test("POST /api/v1/sync/pause and /resume manage queue state", async () => {
      const pauseRes = await request(app)
        .post("/api/v1/sync/pause")
        .set("X-APS-Secret", config.SERVER_SHARED_SECRET);

      assert.equal(pauseRes.status, 200);
      assert.equal(pauseRes.body.paused, true);
      assert.equal(queueService.isPaused(), true);

      const resumeRes = await request(app)
        .post("/api/v1/sync/resume")
        .set("X-APS-Secret", config.SERVER_SHARED_SECRET);

      assert.equal(resumeRes.status, 200);
      assert.equal(resumeRes.body.paused, false);
      assert.equal(queueService.isPaused(), false);

      // Keep paused for the remaining unit-level endpoint tests
      queueService.pause();
    });

    test("POST /api/v1/sync/:submissionId/retry returns 404 for non-existent submission", async () => {
      const res = await request(app)
        .post("/api/v1/sync/99999/retry")
        .set("X-APS-Secret", config.SERVER_SHARED_SECRET);

      assert.equal(res.status, 404);
      assert.equal(res.body.error.code, "SUBMISSION_NOT_FOUND");
    });

    test("POST /api/v1/sync/:submissionId/retry returns 409 if submission already synced", async () => {
      const ingestRes = await request(app)
        .post("/api/v1/submissions")
        .set("X-APS-Secret", config.SERVER_SHARED_SECRET)
        .send({
          ...leetcodePayload,
          platformSubmissionId: "sub-synced-test-1",
        });

      assert.equal(ingestRes.status, 202);
      const submissionId = ingestRes.body.submissionId;

      const db = getDb();
      db.prepare("UPDATE submissions SET status = 'synced' WHERE id = ?").run(submissionId);

      const retryRes = await request(app)
        .post(`/api/v1/sync/${submissionId}/retry`)
        .set("X-APS-Secret", config.SERVER_SHARED_SECRET);

      assert.equal(retryRes.status, 409);
      assert.equal(retryRes.body.error.code, "ALREADY_SYNCED");
    });

    test("POST /api/v1/sync/:submissionId/retry re-queues failed job", async () => {
      const ingestRes = await request(app)
        .post("/api/v1/submissions")
        .set("X-APS-Secret", config.SERVER_SHARED_SECRET)
        .send({
          ...leetcodePayload,
          platformSubmissionId: "sub-failed-test-2",
        });

      assert.equal(ingestRes.status, 202);
      const submissionId = ingestRes.body.submissionId;
      const jobId = ingestRes.body.jobId;

      const db = getDb();
      updateJobStatus(db, jobId, {
        status: "failed",
        errorCode: "NETWORK_ERROR",
        errorMessage: "Connection timed out",
      });
      db.prepare("UPDATE sync_jobs SET attempts = 3 WHERE id = ?").run(jobId);
      db.prepare("UPDATE submissions SET status = 'failed' WHERE id = ?").run(submissionId);

      const retryRes = await request(app)
        .post(`/api/v1/sync/${submissionId}/retry`)
        .set("X-APS-Secret", config.SERVER_SHARED_SECRET);

      assert.equal(retryRes.status, 202);
      assert.equal(retryRes.body.status, "queued");

      const recheckedJob = getJobById(db, jobId);
      assert.equal(recheckedJob.status, "queued");
      assert.equal(recheckedJob.attempts, 0);
      assert.equal(recheckedJob.error_code, null);
    });
  });

  describe("Pipeline Service Execution", () => {
    test("runs end-to-end sync job with mock GitHub service", async () => {
      const ingestRes = await request(app)
        .post("/api/v1/submissions")
        .set("X-APS-Secret", config.SERVER_SHARED_SECRET)
        .send({
          ...leetcodePayload,
          platformSubmissionId: "sub-e2e-1",
        });

      assert.equal(ingestRes.status, 202);
      const submissionId = ingestRes.body.submissionId;
      const jobId = ingestRes.body.jobId;

      const committedFiles = [];
      const mockGithub = {
        upsertFile: async ({ path: filePath, content, message, allowUpdate }) => {
          const finalMsg = typeof message === "function" ? message(false) : message;
          committedFiles.push({ path: filePath, content, message: finalMsg, allowUpdate });
          return {
            commitSha: "sha-test-abc-123",
            commitUrl: "https://github.com/mock/repo/commit/sha-test-abc-123",
            updated: false,
          };
        },
      };

      const db = getDb();
      const pipelineRes = await runJob(jobId, { db, githubService: mockGithub });

      assert.equal(pipelineRes.status, "succeeded");
      assert.equal(pipelineRes.commitSha, "sha-test-abc-123");

      // Verify solution and readme were committed
      assert.equal(committedFiles.length, 2);
      assert.equal(committedFiles[0].path, "leetcode/0001-two-sum/solution.cpp");
      assert.equal(committedFiles[0].message, "feat(leetcode): add 0001 two-sum (cpp)");
      assert.equal(committedFiles[1].path, "leetcode/0001-two-sum/README.md");

      // Verify database updates
      const updatedJob = getJobById(db, jobId);
      assert.equal(updatedJob.status, "succeeded");
      assert.equal(updatedJob.repo_path, "leetcode/0001-two-sum/solution.cpp");
      assert.equal(updatedJob.commit_sha, "sha-test-abc-123");

      const updatedSub = getSubmissionById(db, submissionId);
      assert.equal(updatedSub.status, "synced");
    });

    test("skips GitHub sync when file already exists and SYNC_UPDATE_EXISTING is false", async () => {
      const ingestRes = await request(app)
        .post("/api/v1/submissions")
        .set("X-APS-Secret", config.SERVER_SHARED_SECRET)
        .send({
          ...leetcodePayload,
          platformSubmissionId: "sub-e2e-skip-1",
          code: "class Solution { /* different code */ };",
        });

      assert.equal(ingestRes.status, 202);
      const submissionId = ingestRes.body.submissionId;
      const jobId = ingestRes.body.jobId;

      const mockGithub = {
        upsertFile: async () => ({
          skipped: true,
          commitSha: null,
          commitUrl: null,
          updated: false,
        }),
      };

      const db = getDb();
      const pipelineRes = await runJob(jobId, { db, githubService: mockGithub });

      assert.equal(pipelineRes.status, "skipped");

      const updatedJob = getJobById(db, jobId);
      assert.equal(updatedJob.status, "succeeded");
      assert.match(updatedJob.error_message, /Skipped/);

      const updatedSub = getSubmissionById(db, submissionId);
      assert.equal(updatedSub.status, "skipped");
    });
  });
});

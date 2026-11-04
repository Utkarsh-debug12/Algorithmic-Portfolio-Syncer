import { test, describe, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { runMigrations } from "../../scripts/migrate.js";
import { ingestSubmission, getSubmission, getRecent } from "../../src/services/ingest.service.js";
import { queueService } from "../../src/services/queue.service.js";

describe("Ingest Service Deduplication", () => {
  let db;
  let leetcodeFixture;
  let codeforcesFixture;

  beforeEach(() => {
    queueService.pause();
    queueService.clear();

    db = new Database(":memory:");
    runMigrations(db);

    leetcodeFixture = JSON.parse(
      fs.readFileSync(
        path.resolve(import.meta.dirname, "../fixtures/leetcode-accepted.json"),
        "utf-8"
      )
    );
    codeforcesFixture = JSON.parse(
      fs.readFileSync(
        path.resolve(import.meta.dirname, "../fixtures/codeforces-accepted.json"),
        "utf-8"
      )
    );
  });

  afterEach(() => {
    queueService.clear();
    queueService.resume();
    db.close();
  });

  test("ingests new submission and queues a sync job", () => {
    const res = ingestSubmission(leetcodeFixture, db);

    assert.equal(res.status, "queued");
    assert.ok(typeof res.submissionId === "number");
    assert.ok(typeof res.jobId === "number");

    const fetched = getSubmission(res.submissionId, db);
    assert.equal(fetched.platform, "leetcode");
    assert.equal(fetched.problem_slug, "two-sum");
    assert.equal(fetched.job_id, res.jobId);
    assert.equal(fetched.job_status, "queued");
  });

  test("detects exact duplicate submission ID and returns duplicate without creating a job", () => {
    const first = ingestSubmission(leetcodeFixture, db);
    assert.equal(first.status, "queued");

    const second = ingestSubmission(leetcodeFixture, db);
    assert.equal(second.status, "duplicate");
    assert.equal(second.existingSubmissionId, first.submissionId);

    // Verify only 1 job exists in sync_jobs
    const jobsCount = db.prepare("SELECT COUNT(*) as count FROM sync_jobs").get().count;
    assert.equal(jobsCount, 1);
  });

  test("detects identical code hash with different submission ID and returns duplicate", () => {
    const first = ingestSubmission(leetcodeFixture, db);
    assert.equal(first.status, "queued");

    // Same code and problem, but different platformSubmissionId
    const resubmitted = {
      ...leetcodeFixture,
      platformSubmissionId: "9999999999",
      code: leetcodeFixture.code + "  \r\n", // slight whitespace variance
    };

    const second = ingestSubmission(resubmitted, db);
    assert.equal(second.status, "duplicate");
    assert.equal(second.existingSubmissionId, first.submissionId);

    const jobsCount = db.prepare("SELECT COUNT(*) as count FROM sync_jobs").get().count;
    assert.equal(jobsCount, 1);
  });

  test("allows different accepted code for the same problem", () => {
    const first = ingestSubmission(leetcodeFixture, db);
    assert.equal(first.status, "queued");

    const differentCode = {
      ...leetcodeFixture,
      platformSubmissionId: "8888888888",
      code: "class Solution {\npublic:\n    vector<int> twoSum(vector<int>& n, int t) { return {}; }\n};",
    };

    const second = ingestSubmission(differentCode, db);
    assert.equal(second.status, "queued");
    assert.notEqual(second.submissionId, first.submissionId);

    const jobsCount = db.prepare("SELECT COUNT(*) as count FROM sync_jobs").get().count;
    assert.equal(jobsCount, 2);
  });

  test("ingests codeforces fixture successfully", () => {
    const res = ingestSubmission(codeforcesFixture, db);
    assert.equal(res.status, "queued");

    const recent = getRecent(10, db);
    assert.equal(recent.length, 1);
    assert.equal(recent[0].platform, "codeforces");
    assert.equal(recent[0].problem_key, "1352C");
  });

  test("rejects unsupported programming language with UNSUPPORTED_LANGUAGE AppError", () => {
    const unsupported = {
      ...leetcodeFixture,
      language: "rust",
    };

    assert.throws(
      () => ingestSubmission(unsupported, db),
      (err) => {
        assert.equal(err.code, "UNSUPPORTED_LANGUAGE");
        assert.equal(err.httpStatus, 422);
        return true;
      }
    );
  });
});

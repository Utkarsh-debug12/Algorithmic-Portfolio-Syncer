import { test, describe, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { runMigrations } from "../../scripts/migrate.js";
import { closeDb, setDb } from "../../src/repositories/db.js";
import { queueService } from "../../src/services/queue.service.js";
import { runJob } from "../../src/services/pipeline.service.js";
import { ingestSubmission } from "../../src/services/ingest.service.js";
import { getJobById } from "../../src/repositories/sync-jobs.repo.js";
import { getSubmissionById } from "../../src/repositories/submissions.repo.js";
import { formatCode } from "../../src/services/formatter.service.js";

describe("Pipeline Formatting Integration (Phase 4 Exit Check)", () => {
  let testDb;
  let leetcodeFixture;
  let codeforcesFixture;

  before(() => {
    queueService.pause();
    queueService.clear();

    testDb = new Database(":memory:");
    runMigrations(testDb);
    setDb(testDb);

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

  test("unformatted C++ fixture produces formatted code in committed solution", async () => {
    const unformattedCode = "class   Solution  { public: vector<int> twoSum( ){ return  {}; } };";
    const payload = {
      ...leetcodeFixture,
      platformSubmissionId: "sub-cpp-format-1",
      code: unformattedCode,
    };

    const ingestRes = ingestSubmission(payload, testDb);
    assert.equal(ingestRes.status, "queued");

    let committedSolutionContent = null;
    const mockGithub = {
      upsertFile: async ({ path: filePath, content }) => {
        if (filePath.endsWith("solution.cpp")) {
          committedSolutionContent = content;
        }
        return {
          commitSha: "sha-formatted-cpp",
          commitUrl: "https://github.com/mock/commit/sha-formatted-cpp",
          updated: false,
        };
      },
    };

    const res = await runJob(ingestRes.jobId, { db: testDb, githubService: mockGithub });
    assert.equal(res.status, "succeeded");

    const job = getJobById(testDb, ingestRes.jobId);
    assert.equal(job.status, "succeeded");
    const sub = getSubmissionById(testDb, ingestRes.submissionId);
    assert.equal(sub.status, "synced");

    assert.ok(committedSolutionContent);
    // Should contain formatted structure with spaces and clean braces
    assert.match(committedSolutionContent, /vector<int> twoSum\(\)/);
  });

  test("unformatted Python fixture produces formatted code in committed solution", async () => {
    const unformattedPy = "def solve( ):\n    a= [ 1 , 2 ,3 ]\n    return sum( a )\n";
    const payload = {
      ...codeforcesFixture,
      platformSubmissionId: "sub-py-format-1",
      language: "python",
      code: unformattedPy,
    };

    const ingestRes = ingestSubmission(payload, testDb);
    assert.equal(ingestRes.status, "queued");

    let committedSolutionContent = null;
    const mockGithub = {
      upsertFile: async ({ path: filePath, content }) => {
        if (filePath.endsWith("solution.py")) {
          committedSolutionContent = content;
        }
        return {
          commitSha: "sha-formatted-py",
          commitUrl: "https://github.com/mock/commit/sha-formatted-py",
          updated: false,
        };
      },
    };

    const res = await runJob(ingestRes.jobId, { db: testDb, githubService: mockGithub });
    assert.equal(res.status, "succeeded");

    assert.ok(committedSolutionContent);
    // Black formats `a= [ 1 , 2 ,3 ]` -> `a = [1, 2, 3]`
    assert.match(committedSolutionContent, /a = \[1, 2, 3\]/);
  });

  test("removing clang-format (fail-open) still produces a successful commit with unformatted code", async () => {
    const unformattedCode = "int  main( ){ return  0 ; }";
    const payload = {
      ...leetcodeFixture,
      platformSubmissionId: "sub-failopen-1",
      code: unformattedCode,
    };

    const ingestRes = ingestSubmission(payload, testDb);
    let committedSolutionContent = null;
    const mockGithub = {
      upsertFile: async ({ path: filePath, content }) => {
        if (filePath.endsWith("solution.cpp")) {
          committedSolutionContent = content;
        }
        return {
          commitSha: "sha-failopen",
          commitUrl: "https://github.com/mock/commit/sha-failopen",
          updated: false,
        };
      },
    };

    // Override formatCode to point to a missing binary path
    const missingFormatter = async ({ language, code }) => {
      return formatCode({
        language,
        code,
        clangFormatBin: "/missing/binary/path/clang-format",
      });
    };

    const res = await runJob(ingestRes.jobId, {
      db: testDb,
      githubService: mockGithub,
      formatCode: missingFormatter,
    });

    assert.equal(res.status, "succeeded");

    const job = getJobById(testDb, ingestRes.jobId);
    assert.equal(job.status, "succeeded");
    assert.ok(committedSolutionContent);
    // Unformatted code was committed without failing the job
    assert.match(committedSolutionContent, /int {2}main\( \)/);
  });
});

import { test, describe, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import Database from "better-sqlite3";
import { runMigrations } from "../../scripts/migrate.js";
import { closeDb, setDb } from "../../src/repositories/db.js";
import { queueService } from "../../src/services/queue.service.js";
import { runJob } from "../../src/services/pipeline.service.js";
import { ingestSubmission } from "../../src/services/ingest.service.js";
import { getJobById } from "../../src/repositories/sync-jobs.repo.js";

describe("Pipeline Service - Complexity Analysis Integration", () => {
  let testDb;

  before(() => {
    queueService.pause();
    queueService.clear();

    testDb = new Database(":memory:");
    runMigrations(testDb);
    setDb(testDb);
  });

  beforeEach(() => {
    testDb.prepare("DELETE FROM sync_jobs").run();
    testDb.prepare("DELETE FROM submissions").run();
    testDb.prepare("DELETE FROM problems").run();
    testDb.prepare("DELETE FROM analyses").run();
    testDb.prepare("DELETE FROM llm_usage").run();
  });

  after(() => {
    queueService.clear();
    queueService.resume();
    closeDb();
  });

  test("solution commits with complexity header and analysis_status=succeeded when analyzer succeeds", async () => {
    const ingestResult = ingestSubmission({
      platform: "leetcode",
      platformSubmissionId: "sub-analysis-1",
      problem: {
        id: "1",
        slug: "two-sum",
        title: "Two Sum",
        difficulty: "Easy",
        url: "https://leetcode.com/problems/two-sum/",
        tags: ["array"],
      },
      language: "cpp",
      code: "class Solution { public: vector<int> twoSum() {} };",
      result: { status: "Accepted", runtimeMs: 3, memoryMb: 11.2 },
      submittedAt: "2026-11-04T10:15:30.000Z",
    });

    const jobId = ingestResult.jobId;

    const committedFiles = {};
    const mockGithub = {
      upsertFile: async ({ path: filePath, content }) => {
        committedFiles[filePath] = content;
        return {
          commitSha: "sha-analysis-ok",
          commitUrl: "https://github.com/test",
          skipped: false,
        };
      },
    };

    const mockAnalyze = async () => ({
      status: "succeeded",
      analysis: {
        timeComplexity: "O(n)",
        spaceComplexity: "O(n)",
        explanation: "One-pass hash table.",
      },
    });

    const result = await runJob(jobId, {
      db: testDb,
      githubService: mockGithub,
      analyzeCode: mockAnalyze,
    });

    assert.equal(result.status, "succeeded");

    const job = getJobById(testDb, jobId);
    assert.equal(job.status, "succeeded");
    assert.equal(job.analysis_status, "succeeded");

    const solContent = committedFiles["leetcode/0001-two-sum/solution.cpp"];
    assert.ok(solContent.includes("// Complexity:  Time O(n)  |  Space O(n)   [LLM-estimated]"));

    const readmeContent = committedFiles["leetcode/0001-two-sum/README.md"];
    assert.ok(readmeContent.includes("## Complexity"));
    assert.ok(readmeContent.includes("| Time | O(n) |"));
    assert.ok(
      readmeContent.includes("> *Complexity annotations are LLM-generated and may be inaccurate.*")
    );
  });

  test("commit still succeeds and analysis_status=failed when analyzer fails (fail-open)", async () => {
    const ingestResult = ingestSubmission({
      platform: "leetcode",
      platformSubmissionId: "sub-analysis-fail",
      problem: {
        id: "2",
        slug: "add-two-numbers",
        title: "Add Two Numbers",
        difficulty: "Medium",
        url: "https://leetcode.com/problems/add-two-numbers/",
        tags: ["linked-list"],
      },
      language: "cpp",
      code: "class Solution {};",
      result: { status: "Accepted", runtimeMs: 15, memoryMb: 70.5 },
      submittedAt: "2026-11-04T10:20:00.000Z",
    });

    const jobId = ingestResult.jobId;

    const committedFiles = {};
    const mockGithub = {
      upsertFile: async ({ path: filePath, content }) => {
        committedFiles[filePath] = content;
        return { commitSha: "sha-fail-open", commitUrl: "https://github.com/test", skipped: false };
      },
    };

    // Simulate an invalid API key / analyzer error
    const mockAnalyzeFailing = async () => ({
      status: "failed",
      reason: "LLM_AUTH",
      message: "Anthropic authentication failed - check ANTHROPIC_API_KEY",
      analysis: null,
    });

    const result = await runJob(jobId, {
      db: testDb,
      githubService: mockGithub,
      analyzeCode: mockAnalyzeFailing,
    });

    // Commit must still succeed!
    assert.equal(result.status, "succeeded");

    const job = getJobById(testDb, jobId);
    assert.equal(job.status, "succeeded");
    assert.equal(job.analysis_status, "failed");

    const solContent = committedFiles["leetcode/0002-add-two-numbers/solution.cpp"];
    assert.ok(!solContent.includes("Complexity:"));

    const readmeContent = committedFiles["leetcode/0002-add-two-numbers/README.md"];
    assert.ok(!readmeContent.includes("## Complexity"));
  });
});

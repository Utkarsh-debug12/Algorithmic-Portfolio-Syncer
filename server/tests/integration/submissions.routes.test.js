import { test, describe, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import request from "supertest";
import Database from "better-sqlite3";
import { createApp } from "../../src/app.js";
import { runMigrations } from "../../scripts/migrate.js";
import { closeDb, setDb } from "../../src/repositories/db.js";
import { config } from "../../src/config.js";
import { queueService } from "../../src/services/queue.service.js";

describe("Submissions API Routes", () => {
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

  after(() => {
    queueService.clear();
    queueService.resume();
    closeDb();
  });

  test("rejects POST /api/v1/submissions without secret with 401", async () => {
    const res = await request(app).post("/api/v1/submissions").send(leetcodePayload);

    assert.equal(res.status, 401);
    assert.equal(res.body.error.code, "UNAUTHORIZED");
  });

  test("rejects invalid payload with 422 VALIDATION_ERROR", async () => {
    const res = await request(app)
      .post("/api/v1/submissions")
      .set("X-APS-Secret", config.SERVER_SHARED_SECRET)
      .send({ platform: "unknown-platform" });

    assert.equal(res.status, 422);
    assert.equal(res.body.error.code, "VALIDATION_ERROR");
  });

  test("rejects unsupported language with 422 UNSUPPORTED_LANGUAGE", async () => {
    const payload = { ...leetcodePayload, language: "java" };
    const res = await request(app)
      .post("/api/v1/submissions")
      .set("X-APS-Secret", config.SERVER_SHARED_SECRET)
      .send(payload);

    assert.equal(res.status, 422);
    assert.equal(res.body.error.code, "UNSUPPORTED_LANGUAGE");
  });

  test("ingests valid payload and responds with 202 Accepted and queued status", async () => {
    const res = await request(app)
      .post("/api/v1/submissions")
      .set("X-APS-Secret", config.SERVER_SHARED_SECRET)
      .send(leetcodePayload);

    assert.equal(res.status, 202);
    assert.equal(res.body.status, "queued");
    assert.ok(typeof res.body.submissionId === "number");
    assert.ok(typeof res.body.jobId === "number");
  });

  test("resending duplicate payload responds with 200 OK and duplicate status", async () => {
    const res = await request(app)
      .post("/api/v1/submissions")
      .set("X-APS-Secret", config.SERVER_SHARED_SECRET)
      .send(leetcodePayload);

    assert.equal(res.status, 200);
    assert.equal(res.body.status, "duplicate");
    assert.ok(typeof res.body.existingSubmissionId === "number");
  });

  test("GET /api/v1/submissions/recent returns list of recent submissions", async () => {
    const res = await request(app)
      .get("/api/v1/submissions/recent?limit=5")
      .set("X-APS-Secret", config.SERVER_SHARED_SECRET);

    assert.equal(res.status, 200);
    assert.ok(Array.isArray(res.body));
    assert.equal(res.body.length, 1);
    assert.equal(res.body[0].platform, "leetcode");
  });

  test("GET /api/v1/submissions/:id returns single submission", async () => {
    const recentRes = await request(app)
      .get("/api/v1/submissions/recent")
      .set("X-APS-Secret", config.SERVER_SHARED_SECRET);

    const submissionId = recentRes.body[0].id;
    const res = await request(app)
      .get(`/api/v1/submissions/${submissionId}`)
      .set("X-APS-Secret", config.SERVER_SHARED_SECRET);

    assert.equal(res.status, 200);
    assert.equal(res.body.id, submissionId);
    assert.equal(res.body.problem_slug, "two-sum");
  });

  test("GET /api/v1/submissions/:id returns 404 for non-existent submission", async () => {
    const res = await request(app)
      .get("/api/v1/submissions/999999")
      .set("X-APS-Secret", config.SERVER_SHARED_SECRET);

    assert.equal(res.status, 404);
    assert.equal(res.body.error.code, "SUBMISSION_NOT_FOUND");
  });
});

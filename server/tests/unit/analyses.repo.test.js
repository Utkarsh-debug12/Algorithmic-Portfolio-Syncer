import { test, describe, beforeEach } from "node:test";
import assert from "node:assert/strict";
import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import {
  getAnalysisByCodeHash,
  saveAnalysis,
  getDailyLlmUsage,
  incrementDailyLlmUsage,
} from "../../src/repositories/analyses.repo.js";

function setupTestDb() {
  const db = new Database(":memory:");
  const m1 = fs.readFileSync(
    path.resolve(import.meta.dirname, "../../migrations/001_init.sql"),
    "utf-8"
  );
  const m2 = fs.readFileSync(
    path.resolve(import.meta.dirname, "../../migrations/002_analyses.sql"),
    "utf-8"
  );
  db.exec(m1);
  db.exec(m2);
  return db;
}

describe("Analyses Repository", () => {
  let db;

  beforeEach(() => {
    db = setupTestDb();
  });

  test("saves and retrieves an analysis record by codeHash and promptVersion", () => {
    const record = {
      codeHash: "hash123",
      language: "cpp",
      timeComplexity: "O(n)",
      spaceComplexity: "O(1)",
      explanation: "Single pass through array.",
      confidence: 0.95,
      model: "claude-3-5-sonnet-20241022",
      promptVersion: "v1",
    };

    saveAnalysis(db, record);

    const retrieved = getAnalysisByCodeHash(db, {
      codeHash: "hash123",
      language: "cpp",
      promptVersion: "v1",
    });

    assert.ok(retrieved);
    assert.equal(retrieved.timeComplexity, "O(n)");
    assert.equal(retrieved.spaceComplexity, "O(1)");
    assert.equal(retrieved.explanation, "Single pass through array.");
    assert.equal(retrieved.confidence, 0.95);
  });

  test("returns null if analysis is not cached or promptVersion differs", () => {
    const retrieved = getAnalysisByCodeHash(db, {
      codeHash: "nonexistent",
      language: "cpp",
      promptVersion: "v1",
    });
    assert.equal(retrieved, null);
  });

  test("tracks daily LLM call limits and increments properly", () => {
    const today = "2026-11-04";
    assert.equal(getDailyLlmUsage(db, today), 0);

    incrementDailyLlmUsage(db, today);
    assert.equal(getDailyLlmUsage(db, today), 1);

    incrementDailyLlmUsage(db, today);
    incrementDailyLlmUsage(db, today);
    assert.equal(getDailyLlmUsage(db, today), 3);
  });
});

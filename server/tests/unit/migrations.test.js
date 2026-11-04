import { test, describe } from "node:test";
import assert from "node:assert/strict";
import Database from "better-sqlite3";
import { runMigrations } from "../../scripts/migrate.js";

describe("Database Migrations", () => {
  test("creates all tables and tracks applied versions in memory db", () => {
    const memDb = new Database(":memory:");
    memDb.pragma("foreign_keys = ON");

    const applied = runMigrations(memDb);
    assert.deepEqual(applied, ["001_init.sql", "002_analyses.sql"]);

    // Check schema_migrations
    const versions = memDb
      .prepare("SELECT version FROM schema_migrations ORDER BY version")
      .all()
      .map((r) => r.version);
    assert.deepEqual(versions, ["001_init.sql", "002_analyses.sql"]);

    // Check tables exist
    const tables = memDb
      .prepare(
        "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name"
      )
      .all()
      .map((r) => r.name);

    assert.ok(tables.includes("problems"));
    assert.ok(tables.includes("submissions"));
    assert.ok(tables.includes("sync_jobs"));
    assert.ok(tables.includes("settings"));
    assert.ok(tables.includes("analyses"));
    assert.ok(tables.includes("llm_usage"));
    assert.ok(tables.includes("schema_migrations"));

    // Check idempotency - re-running returns empty array
    const secondRun = runMigrations(memDb);
    assert.deepEqual(secondRun, []);

    memDb.close();
  });
});

import fs from "node:fs";
import path from "node:path";
import { getDb } from "../src/repositories/db.js";
import { logger } from "../src/logger.js";

export function runMigrations(dbInstance = getDb(), migrationsDir) {
  const dir = migrationsDir || path.resolve(import.meta.dirname, "../migrations");

  dbInstance.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version     TEXT PRIMARY KEY,
      applied_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
    );
  `);

  const appliedRows = dbInstance.prepare("SELECT version FROM schema_migrations").all();
  const appliedSet = new Set(appliedRows.map((r) => r.version));

  const files = fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".sql"))
    .sort();

  const newlyApplied = [];

  for (const file of files) {
    if (appliedSet.has(file)) {
      continue;
    }

    const filePath = path.join(dir, file);
    const sql = fs.readFileSync(filePath, "utf-8");

    const applyTransaction = dbInstance.transaction(() => {
      dbInstance.exec(sql);
      dbInstance.prepare("INSERT INTO schema_migrations (version) VALUES (?)").run(file);
    });

    applyTransaction();
    newlyApplied.push(file);
    logger.info({ migration: file }, "Applied database migration");
  }

  return newlyApplied;
}

// Execute when invoked directly
if (process.argv[1] === import.meta.filename) {
  try {
    const applied = runMigrations();
    logger.info({ count: applied.length }, "Migration run completed successfully");
    process.exit(0);
  } catch (err) {
    logger.error({ err }, "Migration failed");
    process.exit(1);
  }
}

import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { config } from "../config.js";

let dbInstance = null;

export function getDb(dbPath = config.DB_PATH) {
  if (dbInstance) {
    return dbInstance;
  }

  if (dbPath !== ":memory:") {
    const repoRoot = path.resolve(import.meta.dirname, "../../../");
    let resolvedPath;
    if (path.isAbsolute(dbPath)) {
      resolvedPath = dbPath;
    } else if (process.cwd().endsWith("/server") || process.cwd().endsWith("\\server")) {
      resolvedPath = path.resolve(repoRoot, dbPath);
    } else {
      resolvedPath = path.resolve(process.cwd(), dbPath);
    }
    const dir = path.dirname(resolvedPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    dbInstance = new Database(resolvedPath);
  } else {
    dbInstance = new Database(":memory:");
  }

  dbInstance.pragma("journal_mode = WAL");
  dbInstance.pragma("foreign_keys = ON");
  dbInstance.pragma("busy_timeout = 5000");

  return dbInstance;
}

export function setDb(db) {
  if (dbInstance && dbInstance !== db) {
    dbInstance.close();
  }
  dbInstance = db;
}

export function closeDb() {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
  }
}

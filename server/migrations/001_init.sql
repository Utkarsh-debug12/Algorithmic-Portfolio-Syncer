CREATE TABLE IF NOT EXISTS schema_migrations (
  version     TEXT PRIMARY KEY,
  applied_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS problems (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  platform     TEXT NOT NULL CHECK (platform IN ('leetcode','codeforces')),
  problem_key  TEXT NOT NULL,               -- LeetCode: question frontend id, CF: '1352C'
  slug         TEXT NOT NULL,
  title        TEXT NOT NULL,
  difficulty   TEXT,                         -- Easy/Medium/Hard or CF rating as text
  url          TEXT NOT NULL,
  tags_json    TEXT NOT NULL DEFAULT '[]',
  created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE (platform, problem_key)
);

CREATE TABLE IF NOT EXISTS submissions (
  id                       INTEGER PRIMARY KEY AUTOINCREMENT,
  problem_id               INTEGER NOT NULL REFERENCES problems(id) ON DELETE CASCADE,
  platform                 TEXT NOT NULL,
  platform_submission_id   TEXT NOT NULL,
  language                 TEXT NOT NULL CHECK (language IN ('cpp','python')),
  code_hash                TEXT NOT NULL,    -- sha256 of normalized (LF, trimmed) source
  code_raw                 TEXT NOT NULL,    -- original code as submitted
  runtime_ms               INTEGER,
  memory_mb                REAL,
  runtime_percentile       REAL,
  memory_percentile        REAL,
  submitted_at             TEXT NOT NULL,
  received_at              TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  status                   TEXT NOT NULL DEFAULT 'queued'
                             CHECK (status IN ('queued','processing','synced','failed','skipped')),
  UNIQUE (platform, platform_submission_id),            -- exact duplicate guard
  UNIQUE (platform, problem_id, language, code_hash)    -- identical-code guard
);

CREATE INDEX IF NOT EXISTS idx_submissions_status   ON submissions(status);
CREATE INDEX IF NOT EXISTS idx_submissions_received ON submissions(received_at DESC);

CREATE TABLE IF NOT EXISTS sync_jobs (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  submission_id    INTEGER NOT NULL REFERENCES submissions(id) ON DELETE CASCADE,
  status           TEXT NOT NULL DEFAULT 'queued'
                     CHECK (status IN ('queued','running','succeeded','failed')),
  attempts         INTEGER NOT NULL DEFAULT 0,
  next_run_at      TEXT,
  error_code       TEXT,                     -- e.g. GITHUB_AUTH, FORMAT_FAILED
  error_message    TEXT,
  repo_path        TEXT,                     -- e.g. leetcode/0001-two-sum/solution.cpp
  commit_sha       TEXT,
  commit_url       TEXT,
  analysis_status  TEXT NOT NULL DEFAULT 'not_requested'
                     CHECK (analysis_status IN ('not_requested','succeeded','failed','skipped')),
  created_at       TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at       TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE INDEX IF NOT EXISTS idx_jobs_status_next ON sync_jobs(status, next_run_at);

CREATE TABLE IF NOT EXISTS settings (
  key         TEXT PRIMARY KEY,
  value       TEXT NOT NULL,
  updated_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

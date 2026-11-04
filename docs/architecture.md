# Algorithmic Portfolio Syncer - System Architecture & Internal Specification

> This document contains the in-depth system architecture, SQLite data schemas, module boundaries, and internal implementation details for developers and contributors.

---

## 1. System Overview

```text
┌────────────────────────── Browser (Chrome, MV3) ──────────────────────────┐
│                                                                            │
│  leetcode.com page (MAIN world)                                            │
│   └─ leetcode-interceptor.js  ── window.postMessage ──┐                    │
│                                                       ▼                    │
│  Content script (ISOLATED world) bridge.js ── chrome.runtime.sendMessage   │
│                                                       │                    │
│  codeforces.com  ── codeforces.js (status detector) ──┤                    │
│                                                       ▼                    │
│                                   Service Worker (normalize + POST)        │
└───────────────────────────────────────┬───────────────────┬────────────────┘
                                        │ (Direct Mode)     │ (Local Mode)
                                        │ Octokit REST      │ HTTP 127.0.0.1:4310
                                        ▼                   │ Header: X-APS-Secret
                                  GitHub REST API           │
┌───────────────────────── Local machine (macOS) ───────────▼────────────────┐
│  Express Sync Server                                                       │
│   routes -> controllers -> services -> repositories -> SQLite              │
│                                                                            │
│   ingest.service ──► dedupe check ──► queue.service (FIFO, retries)        │
│                                             │                              │
│                                   pipeline.service                         │
│        ┌───────────────┬──────────────┬────────────────┬──────────────┐    │
│        ▼               ▼              ▼                ▼              │    │
│  formatter.service  analyzer.service  render.service  github.service  │    │
│  (clang-format /    (spawn python,    (file + commit  (Octokit,       │    │
│   black)            JSON stdio)       message)        REST API)       │    │
│                          │                                   │        │    │
│                          ▼                                   ▼        │    │
│                  Anthropic Messages API               GitHub REST API │    │
└────────────────────────────────────────────────────────────────────────────┘
```

---

## 2. Component Breakdown

| # | Component | Location | Responsibility |
|---|---|---|---|
| 1 | **Injected Interceptor** | `extension/injected/leetcode-interceptor.js` | Runs in page MAIN world; wraps `fetch` and `XMLHttpRequest` to observe LeetCode submission lifecycle (`/submit/` and `/check/`). |
| 2 | **Content Scripts** | `extension/content/*.js` | `bridge.js` relays window messages to the service worker; `codeforces.js` detects submission verdicts on Codeforces. |
| 3 | **Service Worker** | `extension/background/service-worker.js` | Normalizes payloads into canonical format; routes either directly to GitHub or forwards to local companion server. |
| 4 | **Sync Server** | `server/src/app.js` | Express service handling authentication, validation, job queuing, and pipeline coordination. |
| 5 | **Formatter Service** | `server/src/services/formatter.service.js` | Spawns `clang-format` or `black` over stdio with fail-open semantics. |
| 6 | **Python Analyzer** | `analyzer/src/analyzer/` | Isolated Python package querying Anthropic Claude for Big-O complexity analysis. |
| 7 | **GitHub Service** | `server/src/services/github.service.js` | Manages Git Data API transactions (blobs, trees, atomic commits). |
| 8 | **Database** | `server/src/repositories/db.js` | SQLite WAL mode persistence for idempotency and job retries. |

---

## 3. Data Schema (SQLite)

Located at `server/data/aps.sqlite` (`DB_PATH`). Pragmas: `WAL` journal mode, `foreign_keys = ON`, `busy_timeout = 5000`.

### 3.1 `001_init.sql`
```sql
CREATE TABLE IF NOT EXISTS schema_migrations (
  version     TEXT PRIMARY KEY,
  applied_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS problems (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  platform     TEXT NOT NULL CHECK (platform IN ('leetcode','codeforces')),
  problem_key  TEXT NOT NULL,
  slug         TEXT NOT NULL,
  title        TEXT NOT NULL,
  difficulty   TEXT,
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
  code_hash                TEXT NOT NULL,
  code_raw                 TEXT NOT NULL,
  runtime_ms               INTEGER,
  memory_mb                REAL,
  runtime_percentile       REAL,
  memory_percentile        REAL,
  submitted_at             TEXT NOT NULL,
  received_at              TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  status                   TEXT NOT NULL DEFAULT 'queued'
                             CHECK (status IN ('queued','processing','synced','failed','skipped')),
  UNIQUE (platform, platform_submission_id),
  UNIQUE (platform, problem_id, language, code_hash)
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
  error_code       TEXT,
  error_message    TEXT,
  repo_path        TEXT,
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
```

### 3.2 `002_analyses.sql`
```sql
CREATE TABLE IF NOT EXISTS analyses (
  id                INTEGER PRIMARY KEY AUTOINCREMENT,
  code_hash         TEXT NOT NULL,
  language          TEXT NOT NULL,
  time_complexity   TEXT NOT NULL,
  space_complexity  TEXT NOT NULL,
  explanation       TEXT NOT NULL,
  confidence        REAL NOT NULL CHECK (confidence BETWEEN 0 AND 1),
  model             TEXT NOT NULL,
  prompt_version    TEXT NOT NULL,
  created_at        TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE (code_hash, language, prompt_version)
);

CREATE TABLE IF NOT EXISTS llm_usage (
  day          TEXT NOT NULL,
  call_count   INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day)
);
```

---

## 4. Canonical Submission Payload

Both platforms are transformed into a canonical JSON structure before ingestion:

```json
{
  "platform": "leetcode",
  "platformSubmissionId": "1234567890",
  "problem": {
    "id": "1",
    "slug": "two-sum",
    "title": "Two Sum",
    "difficulty": "Easy",
    "url": "https://leetcode.com/problems/two-sum/",
    "tags": ["array", "hash-table"]
  },
  "language": "cpp",
  "code": "class Solution {\n public:\n  vector<int> twoSum(...) { ... }\n};",
  "result": {
    "status": "Accepted",
    "runtimeMs": 3,
    "memoryMb": 11.2,
    "runtimePercentile": 98.4,
    "memoryPercentile": 74.1
  },
  "submittedAt": "2026-11-04T10:15:30.000Z",
  "client": { "extensionVersion": "0.2.1", "userAgent": "Chrome/120" }
}
```

---

## 5. Architectural Principles

1. **Strict Layering:** `routes → controllers → services → repositories`. No circular dependencies.
2. **Loopback Isolation:** The server binds strictly to `127.0.0.1`. All calls verify the `X-APS-Secret` header using constant-time comparison (`crypto.timingSafeEqual`).
3. **Idempotent Pipelines:** All operations check existing state using cryptographic SHA256 hashes of normalized code.
4. **Fail-Open Design:** Secondary enrichments (code formatting and LLM complexity analysis) must never block code synchronization. If the formatter or LLM fails, the original code is committed and the job records a partial failure.
5. **Process Boundary for LLM:** Python is isolated as a child process using stdin/stdout JSON streaming. No external network daemon or exposed Python sockets.

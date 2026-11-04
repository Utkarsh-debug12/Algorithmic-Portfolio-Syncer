# Algorithmic Portfolio Syncer

[![npm version](https://img.shields.io/npm/v/algorithmic-portfolio-syncer.svg?color=cb3837)](https://www.npmjs.com/package/algorithmic-portfolio-syncer)
[![npm downloads](https://img.shields.io/npm/dm/algorithmic-portfolio-syncer.svg?color=blue)](https://www.npmjs.com/package/algorithmic-portfolio-syncer)
[![GitHub Release](https://img.shields.io/github/v/release/Utkarsh-debug12/Algorithmic-Portfolio-Syncer?color=success)](https://github.com/Utkarsh-debug12/Algorithmic-Portfolio-Syncer/releases)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

> **Quickstart Companion Server:**
> ```bash
> npx algorithmic-portfolio-syncer
> ```

> **TL;DR:** A Manifest V3 browser extension plus a local Node.js/Express background service that detects *Accepted* C++ and Python submissions on LeetCode and Codeforces, formats the code, optionally annotates it with LLM-derived time/space complexity, and pushes a clean, de-duplicated commit to your designated GitHub repository.

This document is the **single source of truth** for the project. Human developers and AI coding assistants must follow it exactly. If code and this document disagree, fix one of them in the same pull request.

---

## Table of Contents

1. [Project Overview](#1-project-overview)
2. [Strict Tech Stack](#2-strict-tech-stack)
3. [Directory Tree](#3-directory-tree)
4. [System Architecture](#4-system-architecture)
5. [Core Features and MVP Scope](#5-core-features-and-mvp-scope)
6. [Data Schema (SQLite)](#6-data-schema-sqlite)
7. [Sync Service API and Module Structure](#7-sync-service-api-and-module-structure)
8. [Environment Variables](#8-environment-variables)
9. [Setup Commands (macOS)](#9-setup-commands-macos)
10. [GitHub Token Configuration](#10-github-token-configuration)
11. [Architecture Rules](#11-architecture-rules)
12. [Do's and Don'ts](#12-dos-and-donts)
13. [Test Verification](#13-test-verification)
14. [Step-by-Step Development Roadmap](#14-step-by-step-development-roadmap)
15. [Security and Privacy Notes](#15-security-and-privacy-notes)
16. [Known Risks and Open Questions](#16-known-risks-and-open-questions)

---

## 1. Project Overview

### The problem

Competitive programmers solve hundreds of problems on LeetCode and Codeforces, but the solutions live inside those platforms. Existing workflows have real pain points:

- **Manual copy/paste** into a Git repo is tedious, so most people stop doing it after a week.
- **No portable portfolio.** Recruiters and peers cannot browse your work, and a platform outage or account issue can cost you your history.
- **Inconsistent organization.** Solutions end up in random folders with random names, unformatted, with no notes on approach or complexity.
- **Duplicate and noisy commits** when scripts naively re-sync everything.
- **No complexity annotation.** Writing Big-O notes by hand is the first thing people skip.

### What this project does

1. **Detects** an accepted submission in the browser (LeetCode, Codeforces) without scraping on a timer.
2. **Normalizes** it into one canonical payload (platform, problem id, language, code, runtime stats).
3. **Formats** the code (`clang-format` for C++, `black` for Python).
4. **Analyzes** time/space complexity with an LLM (premium feature, opt-in).
5. **Commits** a clean file to `GITHUB_REPO` using the GitHub REST API, exactly once per unique accepted solution.

### Target user

A developer on macOS who practices competitive programming in C++ or Python and wants a self-maintaining GitHub portfolio. Single user, single machine, no cloud backend.

### Non-goals

- No hosted multi-user SaaS, accounts, or remote database.
- No support for languages other than C++ and Python in v1.
- No scraping of problem statements beyond title, slug, difficulty, and URL.
- No auto-submitting, auto-solving, or any interaction that modifies platform state.

---

## 2. Strict Tech Stack

Pin these exact versions. Do not upgrade or substitute without updating this section in the same PR.

| Layer | Technology | Exact version |
|---|---|---|
| Extension UI | HTML5, CSS3, vanilla JavaScript (ES2022), **no framework, no bundler** | Manifest V3 |
| Target browsers | Chrome / Chromium-based (Brave, Edge), Firefox deferred to Phase 7 | Chrome 120+ |
| Sync server runtime | Node.js | **22.11.0 (LTS)** |
| Sync server framework | Express.js | **4.21.2** |
| Module system | ES Modules (`"type": "module"`) | n/a |
| Package manager | npm | **10.9.0** (ships with Node 22.11.0) |
| Database | SQLite via `better-sqlite3` | **11.7.0** (SQLite 3.4x bundled) |
| Validation | `zod` | **3.24.1** |
| GitHub client | `@octokit/rest` | **21.0.2** |
| Logging | `pino` | **9.5.0** |
| Env loading | `dotenv` | **16.4.7** |
| Node test runner | Built-in `node:test` + `supertest` | **7.0.0** |
| Analyzer language | Python | **3.12.7** |
| Analyzer deps | `anthropic==0.40.0`, `pydantic==2.10.4`, `python-dotenv==1.0.1` | pinned in `requirements.txt` |
| Python formatter | `black` | **24.10.0** |
| Python tests | `pytest` | **8.3.4** |
| C++ formatter | `clang-format` (Homebrew LLVM) | **18.x** |
| LLM provider | Anthropic Messages API (model set by `LLM_MODEL`, never hard-coded) | n/a |
| Source control API | GitHub REST API | `X-GitHub-Api-Version: 2022-11-28` |
| Dev environment | Visual Studio Code | latest stable |

> Verify each version exists on the registry before the first `npm install` / `pip install`. If a patch version has been yanked, bump the patch only and update this table.

---

## 3. Directory Tree

All new files **must** be placed according to this tree. If a file does not obviously fit, ask or update this section first.

```text
algorithmic-portfolio-syncer/
├── README.md                          # This document (master spec)
├── .env.example                       # Mock env values (committed)
├── .env                               # Real values (NEVER committed)
├── .gitignore
├── .editorconfig
├── .nvmrc                             # 22.11.0
├── .python-version                    # 3.12.7
├── package.json                       # Root scripts that orchestrate everything
│
├── extension/                         # Browser extension (no build step)
│   ├── manifest.json                  # Manifest V3
│   ├── background/
│   │   └── service-worker.js          # Receives events, calls local server
│   ├── content/
│   │   ├── bridge.js                  # ISOLATED world: relays page events to worker
│   │   ├── leetcode.js                # Injects leetcode-interceptor into MAIN world
│   │   └── codeforces.js              # Codeforces DOM + status polling detector
│   ├── injected/
│   │   └── leetcode-interceptor.js    # MAIN world: wraps fetch/XHR, postMessage
│   ├── popup/
│   │   ├── popup.html
│   │   ├── popup.css
│   │   └── popup.js                   # Status, last sync, pause toggle
│   ├── options/
│   │   ├── options.html
│   │   ├── options.css
│   │   └── options.js                 # Server URL, shared secret, repo display
│   ├── shared/
│   │   ├── constants.js               # Message types, default server URL
│   │   └── normalize.js               # Raw platform data -> canonical payload
│   └── icons/                         # 16/32/48/128 png
│
├── server/                            # Node.js + Express local sync service
│   ├── package.json
│   ├── src/
│   │   ├── index.js                   # Entry: loads config, starts HTTP server
│   │   ├── app.js                     # Express app factory (used by tests)
│   │   ├── config.js                  # Zod-validated env config (single source)
│   │   ├── logger.js                  # pino instance with redaction
│   │   ├── routes/
│   │   │   ├── health.routes.js
│   │   │   ├── submissions.routes.js
│   │   │   ├── sync.routes.js
│   │   │   └── settings.routes.js
│   │   ├── controllers/               # HTTP <-> service translation only
│   │   │   ├── submissions.controller.js
│   │   │   ├── sync.controller.js
│   │   │   └── settings.controller.js
│   │   ├── services/                  # All business logic lives here
│   │   │   ├── ingest.service.js      # Validate, dedupe, enqueue
│   │   │   ├── pipeline.service.js    # format -> analyze -> render -> push
│   │   │   ├── formatter.service.js   # Spawns clang-format / black
│   │   │   ├── analyzer.service.js    # Spawns Python analyzer (JSON over stdio)
│   │   │   ├── github.service.js      # Octokit wrapper, commit creation
│   │   │   ├── render.service.js      # Builds file content and commit message
│   │   │   └── queue.service.js       # In-process FIFO worker with retries
│   │   ├── repositories/              # ONLY place SQL is allowed
│   │   │   ├── db.js                  # Opens SQLite, sets pragmas
│   │   │   ├── submissions.repo.js
│   │   │   ├── sync-jobs.repo.js
│   │   │   ├── analyses.repo.js
│   │   │   └── settings.repo.js
│   │   ├── middleware/
│   │   │   ├── auth.js                # X-APS-Secret check
│   │   │   ├── cors.js                # Allow only chrome-extension:// origins
│   │   │   ├── validate.js            # Zod request validation
│   │   │   └── error-handler.js
│   │   ├── schemas/                   # Zod schemas (request/response/payload)
│   │   │   └── submission.schema.js
│   │   └── utils/
│   │       ├── hash.js                # sha256 helpers
│   │       ├── paths.js               # Repo path/slug builders
│   │       └── errors.js              # AppError classes
│   ├── migrations/
│   │   ├── 001_init.sql
│   │   └── 002_analyses.sql
│   ├── scripts/
│   │   ├── migrate.js                 # Applies migrations in order
│   │   └── seed-dev.js                # Optional fake rows for UI dev
│   ├── data/                          # SQLite file lives here (gitignored)
│   │   └── .gitkeep
│   └── tests/
│       ├── unit/
│       ├── integration/
│       └── fixtures/
│           ├── leetcode-accepted.json
│           └── codeforces-accepted.json
│
├── analyzer/                          # Python complexity analysis worker
│   ├── requirements.txt
│   ├── requirements-dev.txt
│   ├── pyproject.toml                 # black + pytest config
│   ├── src/
│   │   └── analyzer/
│   │       ├── __init__.py
│   │       ├── __main__.py            # CLI: reads JSON stdin, writes JSON stdout
│   │       ├── models.py              # Pydantic request/response models
│   │       ├── prompts.py             # Prompt templates (versioned)
│   │       ├── llm_client.py          # Anthropic client wrapper
│   │       └── parse.py               # Strict parse/validate of LLM output
│   └── tests/
│       ├── test_parse.py
│       ├── test_prompts.py
│       └── test_cli.py                # Uses a fake LLM client
│
├── deploy/
│   └── macos/
│       └── com.aps.syncer.plist       # launchd agent template (Phase 6)
│
└── docs/
    ├── architecture.md                # Optional deep dives (must not contradict README)
    └── adr/                           # Architecture decision records
```

### Layout of the target GitHub portfolio repository

The tool writes to a **separate** repo (`GITHUB_REPO`), organized like this:

```text
my-cp-portfolio/
├── README.md                          # Optionally auto-updated index (Phase 5)
├── leetcode/
│   └── 0001-two-sum/
│       ├── solution.cpp
│       ├── solution.py
│       └── README.md                  # Title, difficulty, link, complexity table
└── codeforces/
    └── 1352C-k-th-not-divisible-by-n/
        ├── solution.cpp
        └── README.md
```

---

## 4. System Architecture

### 4.1 Component breakdown

| # | Component | Responsibility | Never does |
|---|---|---|---|
| 1 | **Injected interceptor** (`injected/leetcode-interceptor.js`) | Runs in the page's MAIN world; wraps `fetch` and `XMLHttpRequest` to observe LeetCode's submit and `check` calls | Talks to the local server directly |
| 2 | **Content scripts** (`content/*.js`, `bridge.js`) | Inject the interceptor, relay `window.postMessage` events to the service worker; Codeforces detector reads status DOM/API | Stores secrets or calls GitHub |
| 3 | **Service worker** (`background/service-worker.js`) | Normalizes, deduplicates in-memory bursts, sends `POST /api/v1/submissions` to the local server, shows badge status | Formats code or calls GitHub |
| 4 | **Sync server** (Express) | Auth, validation, persistence, queueing, orchestration | Runs LLM prompts itself (delegates to Python) |
| 5 | **Formatter service** | Runs `clang-format` / `black` through `child_process.spawn` with stdin/stdout | Mutates semantics or strips comments |
| 6 | **Python analyzer** | Calls the LLM and returns validated JSON `{time, space, explanation, confidence}` | Touches SQLite or GitHub |
| 7 | **GitHub service** | Creates or updates files via the REST API using a fine-grained PAT | Force-pushes or rewrites history |
| 8 | **SQLite** | Durable record of submissions, jobs, analyses, settings | Stores your GitHub token |

### 4.2 Architecture diagram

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
└───────────────────────────────────────────────────────┬────────────────────┘
                                                        │ HTTP 127.0.0.1:4310
                                                        │ Header: X-APS-Secret
┌───────────────────────── Local machine (macOS) ───────▼────────────────────┐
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

### 4.3 Data flow: LeetCode "Accepted" to GitHub commit

1. **User clicks Submit** on a LeetCode problem. The page calls `POST /problems/{slug}/submit/` with a JSON body containing `lang`, `question_id`, and `typed_code`. The response contains a `submission_id`.
2. **Interceptor captures the request.** It stores `{slug, lang, typed_code, question_id, submission_id}` in a short-lived in-page map keyed by `submission_id`.
3. **LeetCode polls** `GET /submissions/detail/{submission_id}/check/` until `state === "SUCCESS"`. The interceptor observes each response.
4. **Success gate.** Only when `state === "SUCCESS"` **and** `status_msg === "Accepted"` does the interceptor emit `APS_SUBMISSION_ACCEPTED` via `window.postMessage` with code, runtime, memory, and percentile fields.
5. **Bridge relays** the event to the service worker through `chrome.runtime.sendMessage`.
6. **Service worker normalizes** it with `shared/normalize.js` into the canonical payload (see 4.4) and sends `POST http://127.0.0.1:4310/api/v1/submissions` with the `X-APS-Secret` header.
7. **Ingest service validates** with Zod, computes `code_hash = sha256(normalized_code)`, and runs the dedupe check inside a single SQLite transaction:
   - `UNIQUE(platform, platform_submission_id)` blocks the exact same submission.
   - A second check on `(platform, problem_slug, language, code_hash)` blocks re-submitted identical code.
8. **If new:** insert `submissions` row (`status = 'queued'`) and a `sync_jobs` row, then respond **`202 Accepted`** with `{ submissionId, jobId, status: "queued" }`. **If duplicate:** respond **`200 OK`** with `{ status: "duplicate", existingSubmissionId }`.
9. **Queue worker** picks up the job and runs the pipeline:
   1. `formatter.service` formats code (fail-open: if the formatter is missing, log a warning and keep original code).
   2. If `PREMIUM_ENABLED=true` and a valid `LICENSE_KEY` is present, `analyzer.service` spawns `python -m analyzer`, sends JSON on stdin, and receives `{time_complexity, space_complexity, explanation, confidence}`. Failure here **never blocks** the commit; the analysis section is simply omitted and the job records `analysis_status = 'failed'`.
   3. `render.service` builds the solution file (with a header comment block) and the problem `README.md`.
   4. `github.service` calls `GET /repos/{owner}/{repo}/contents/{path}` to find an existing blob SHA, then `PUT /repos/{owner}/{repo}/contents/{path}` to create or update. One commit per file in MVP; atomic multi-file commits arrive in Phase 5 via the Git Data API.
10. **Persist result:** update the job (`status = 'succeeded'`, `commit_sha`, `commit_url`), update the submission row, and emit a badge update the popup can read via `GET /api/v1/submissions/recent`.
11. **Retry policy:** network and 5xx errors retry 3 times with exponential backoff (2s, 8s, 30s). 401/403/404 from GitHub mark the job `failed` immediately with an actionable error code (`GITHUB_AUTH`, `GITHUB_REPO_NOT_FOUND`). Secondary rate limits honor `Retry-After`.

### 4.4 Canonical submission payload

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
  "client": { "extensionVersion": "0.1.0", "userAgent": "Chrome/120" }
}
```

Language values are limited to `cpp` and `python`. Anything else is rejected with `422 UNSUPPORTED_LANGUAGE` and the extension shows a muted badge, not an error.

### 4.5 Platform detection notes

| Platform | Detection method | Success signal |
|---|---|---|
| LeetCode | MAIN-world `fetch`/XHR wrapper on `/problems/*/submit/` and `/submissions/detail/*/check/` | `state: "SUCCESS"` and `status_msg: "Accepted"` |
| Codeforces | Content script on `/contest/*/my`, `/problemset/status`, `/gym/*/my`; after a submit, poll the user's latest submission row (or `user.status` API with `count=1`) | Verdict text equals `Accepted`; code fetched from `/contest/{c}/submission/{id}` |

> Both platforms can change their internals without notice. All selectors, endpoints, and field names live **only** in `extension/content/` and `extension/injected/`, and every one is covered by a fixture-based test so breakage is caught quickly.

---

## 5. Core Features and MVP Scope

### 5.1 MVP (v0.1): must ship

| ID | Feature | Acceptance criteria |
|---|---|---|
| F1 | LeetCode accepted-submission detection | Accepted C++/Python submission produces exactly one `POST` to the server |
| F2 | Codeforces accepted-submission detection | Same as F1 for `Accepted` verdicts |
| F3 | Local sync server | Runs on `127.0.0.1:4310`, requires `X-APS-Secret`, persists to SQLite |
| F4 | Duplicate prevention | Resubmitting identical accepted code creates **zero** new commits |
| F5 | Code formatting | C++ via `clang-format` (`Google` style by default), Python via `black`; fail-open |
| F6 | GitHub commit | File appears at `{platform}/{id}-{slug}/solution.{ext}` with message `feat(leetcode): add 0001 two-sum (cpp)` |
| F7 | Problem README | Auto-generated `README.md` per problem with title, link, difficulty, runtime stats |
| F8 | Popup status | Shows server reachability, last 10 syncs with commit links, pause toggle |
| F9 | Retry + error surfacing | Failed jobs visible in popup with error code and a "Retry" button |

### 5.2 Premium feature: LLM complexity analysis (v0.2)

| Aspect | Specification |
|---|---|
| Gate | `PREMIUM_ENABLED=true` **and** non-empty `LICENSE_KEY`. In v0.2 the key is validated by local format checking only (stub in `server/src/services/license.service.js`). Real billing and key validation are out of scope for this spec. |
| Input | Formatted code, language, problem title and slug |
| Output (strict JSON) | `{ "time_complexity": "O(n log n)", "space_complexity": "O(n)", "explanation": "≤ 3 sentences", "confidence": 0.0-1.0 }` |
| Placement | Injected as a header comment in the solution file **and** as a table in the problem `README.md` |
| Guardrails | Output validated by Pydantic; complexity strings must match `^O\(.+\)$`; if validation fails once, retry once with a repair prompt; then give up silently |
| Caching | Analyses keyed by `code_hash` in `analyses` table so identical code never calls the LLM twice |
| Cost control | `LLM_MAX_TOKENS`, per-day cap `LLM_DAILY_CALL_LIMIT`, and 20-second timeout |
| Disclosure | README footer states: "Complexity annotations are LLM-generated and may be inaccurate." |

Example header injected into a C++ solution:

```cpp
// Platform:    LeetCode
// Problem:     1. Two Sum (Easy)
// URL:         https://leetcode.com/problems/two-sum/
// Language:    C++
// Runtime:     3 ms (beats 98.4%)  Memory: 11.2 MB (beats 74.1%)
// Complexity:  Time O(n)  |  Space O(n)   [LLM-estimated]
// Synced by:   Algorithmic Portfolio Syncer
```

### 5.3 Post-MVP backlog (not in v0.1 or v0.2)

- Atomic multi-file commits through the Git Data API
- Auto-updating root `README.md` index with solved counts by difficulty/tag
- Additional platforms (AtCoder, HackerRank), Firefox support
- Backfill/import of past submissions
- launchd auto-start and a menu-bar status item
- Configurable commit templates and folder layouts

---

## 6. Data Schema (SQLite)

- **Engine:** SQLite via `better-sqlite3`, file at `server/data/aps.sqlite` (`DB_PATH`).
- **Pragmas (set in `repositories/db.js`):** `journal_mode = WAL`, `foreign_keys = ON`, `busy_timeout = 5000`.
- **Migrations:** plain `.sql` files in `server/migrations/`, applied in lexical order by `npm run migrate`, tracked in `schema_migrations`.
- **Timestamps:** ISO-8601 UTC strings (`TEXT`).

### 6.1 `001_init.sql`

```sql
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
```

### 6.2 `002_analyses.sql`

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
  day          TEXT NOT NULL,                -- YYYY-MM-DD
  call_count   INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day)
);
```

### 6.3 Duplicate prevention rules

| Scenario | Mechanism | Result |
|---|---|---|
| Extension fires twice for the same submission | `UNIQUE(platform, platform_submission_id)` | `200 duplicate`, no job |
| User resubmits identical accepted code | `UNIQUE(platform, problem_id, language, code_hash)` | `200 duplicate`, no job |
| Same problem, **different** accepted code | New row allowed | Repo file **updated** (new commit) only if `SYNC_UPDATE_EXISTING=true`, otherwise skipped |
| Server restarts mid-job | On boot, jobs stuck in `running` reset to `queued` | Idempotent: GitHub step looks up the existing blob SHA first |
| Same code in different languages | Distinct `language` value | Separate files |

`code_hash` is computed over **normalized** source: LF line endings, trailing whitespace stripped per line, single trailing newline.

---

## 7. Sync Service API and Module Structure

**Base URL:** `http://127.0.0.1:4310/api/v1`
**Auth:** every route except `GET /health` requires header `X-APS-Secret: <SERVER_SHARED_SECRET>`.
**CORS:** only origins matching `chrome-extension://<EXTENSION_ID>` are allowed (`EXTENSION_ID` from env).
**Errors:** always `{ "error": { "code": "STRING_CODE", "message": "Human readable", "details": {} } }`.

### 7.1 Endpoints

| Method | Path | Purpose | Success | Notable errors |
|---|---|---|---|---|
| `GET` | `/health` | Liveness, version, DB and tool availability | `200` `{ ok, version, tools: { clangFormat, black, python }, github: "configured"\|"missing" }` | n/a |
| `POST` | `/submissions` | Ingest accepted submission (canonical payload, §4.4) | `202` queued, `200` duplicate | `401`, `422 VALIDATION`, `422 UNSUPPORTED_LANGUAGE` |
| `GET` | `/submissions/recent?limit=10` | Latest submissions with job status (for popup) | `200` array | `401` |
| `GET` | `/submissions/:id` | One submission with job and analysis | `200` | `404` |
| `POST` | `/sync/:submissionId/retry` | Re-queue a failed job | `202` | `404`, `409 ALREADY_SYNCED` |
| `POST` | `/sync/pause` | Pause processing (queue keeps accepting) | `200` | n/a |
| `POST` | `/sync/resume` | Resume processing | `200` | n/a |
| `GET` | `/settings` | Non-secret settings (repo, branch, formatting, premium flag) | `200` | n/a |
| `PUT` | `/settings` | Update mutable settings (`paused`, `updateExisting`, `cppStyle`) | `200` | `422` |
| `POST` | `/github/verify` | Check token validity and repo write access | `200 { login, repo, canPush }` | `401 GITHUB_AUTH`, `404 GITHUB_REPO_NOT_FOUND` |

### 7.2 Example request and response

```http
POST /api/v1/submissions HTTP/1.1
Host: 127.0.0.1:4310
Content-Type: application/json
X-APS-Secret: dev-secret-change-me

{ ...canonical payload from §4.4... }
```

```json
{
  "status": "queued",
  "submissionId": 42,
  "jobId": 42
}
```

### 7.3 Python analyzer contract (stdin/stdout)

The server runs `analyzer/.venv/bin/python -m analyzer` and writes exactly one JSON document to stdin.

**Request**

```json
{
  "language": "cpp",
  "problemTitle": "Two Sum",
  "problemSlug": "two-sum",
  "code": "...formatted source...",
  "promptVersion": "v1"
}
```

**Response (exit code 0)**

```json
{
  "ok": true,
  "timeComplexity": "O(n)",
  "spaceComplexity": "O(n)",
  "explanation": "Single pass with a hash map storing seen values.",
  "confidence": 0.92,
  "model": "claude-sonnet-5-5"
}
```

**Failure (exit code 1):** `{ "ok": false, "errorCode": "LLM_TIMEOUT", "message": "..." }`. Logs go to **stderr only**; stdout must contain exactly one JSON document.

### 7.4 Core module responsibilities

| Module | Exports | Rules |
|---|---|---|
| `config.js` | `config` (frozen object) | Only file allowed to read `process.env` |
| `ingest.service.js` | `ingestSubmission(payload)` | Wraps dedupe + inserts in one transaction |
| `queue.service.js` | `start()`, `enqueue(jobId)`, `pause()`, `resume()` | Single concurrency (1 job at a time) to respect GitHub secondary rate limits |
| `pipeline.service.js` | `runJob(jobId)` | Orchestrates steps, owns error-to-status mapping |
| `formatter.service.js` | `formatCode({language, code})` | Timeout 10s, fail-open |
| `analyzer.service.js` | `analyze({language, code, ...})` | Timeout 25s, returns `null` on failure |
| `render.service.js` | `renderSolutionFile()`, `renderProblemReadme()`, `renderCommitMessage()` | Pure functions, no I/O |
| `github.service.js` | `verifyAccess()`, `upsertFile({path, content, message})` | Only module importing `@octokit/rest` |
| `*.repo.js` | CRUD functions | Only modules importing `better-sqlite3` |

### 7.5 Commit message convention

```text
feat(leetcode): add 0001 two-sum (cpp)
fix(leetcode): update 0001 two-sum (cpp) with faster solution
feat(codeforces): add 1352C k-th-not-divisible-by-n (python)
```

Commits are authored with `GITHUB_COMMIT_AUTHOR_NAME` / `GITHUB_COMMIT_AUTHOR_EMAIL` so they count toward your contribution graph (the email must be verified on your GitHub account).

---

## 8. Environment Variables

Copy `.env.example` to `.env` at the **repository root**. The server and analyzer both read this file. **Never commit `.env`.**

```dotenv
# ───────────── Server ─────────────
NODE_ENV=development                       # development | production | test
SERVER_HOST=127.0.0.1                      # MUST stay loopback. Never 0.0.0.0
SERVER_PORT=4310                           # Local port the extension talks to
SERVER_SHARED_SECRET=dev-secret-change-me  # Random 32+ char string; same value in extension options
EXTENSION_ID=abcdefghijklmnopabcdefghijklmnop  # Chrome extension ID (from chrome://extensions)
LOG_LEVEL=info                             # trace | debug | info | warn | error

# ───────────── Database ─────────────
DB_PATH=./server/data/aps.sqlite           # SQLite file path (relative to repo root)

# ───────────── GitHub ─────────────
GITHUB_TOKEN=github_pat_11AAAAAAA0000000000000_mockmockmockmockmockmockmockmockmockmockmock  # Fine-grained PAT, Contents: Read & write
GITHUB_OWNER=your-github-username          # User or org that owns the portfolio repo
GITHUB_REPO=cp-portfolio                   # Repo name only, not a URL
GITHUB_BRANCH=main                         # Branch commits are written to
GITHUB_COMMIT_AUTHOR_NAME=Ada Lovelace     # Shown on commits
GITHUB_COMMIT_AUTHOR_EMAIL=ada@example.com # Must be verified on GitHub to count in contributions

# ───────────── Sync behavior ─────────────
SYNC_UPDATE_EXISTING=false                 # true = overwrite when a different accepted solution arrives
SYNC_MAX_ATTEMPTS=3                        # Retries per job before marking failed
SYNC_DRY_RUN=false                         # true = run pipeline, log result, skip GitHub write

# ───────────── Formatting ─────────────
CLANG_FORMAT_BIN=/opt/homebrew/bin/clang-format  # Path to clang-format binary
CLANG_FORMAT_STYLE=Google                  # LLVM | Google | Chromium | Mozilla | WebKit
BLACK_BIN=./analyzer/.venv/bin/black       # Path to black binary

# ───────────── Premium: complexity analysis ─────────────
PREMIUM_ENABLED=false                      # Master switch for LLM analysis
LICENSE_KEY=APS-XXXX-XXXX-XXXX             # Placeholder; format-checked locally in v0.2
PYTHON_BIN=./analyzer/.venv/bin/python     # Interpreter used to spawn the analyzer
ANTHROPIC_API_KEY=sk-ant-mock-0000000000000000000000000000  # LLM API key (never logged)
LLM_MODEL=claude-sonnet-5-5                # Model identifier; change without code edits
LLM_MAX_TOKENS=400                         # Output cap per analysis call
LLM_TIMEOUT_SECONDS=20                     # Hard timeout for the API call
LLM_DAILY_CALL_LIMIT=100                   # Max analyses per UTC day
ANALYZER_PROMPT_VERSION=v1                 # Bump when prompts change (invalidates cache)
```

> `server/src/config.js` validates every key with Zod at boot and **exits non-zero** with a clear message if a required key is missing or malformed.

---

## 9. Setup Commands (macOS)

Assumes Apple Silicon or Intel macOS 13+, with Homebrew. Run from a terminal, in order.

### 9.1 System dependencies

```bash
# Homebrew (skip if installed)
/bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"

# Toolchain
brew install git nvm python@3.12 llvm@18 sqlite

# nvm shell setup (add to ~/.zshrc once)
mkdir -p ~/.nvm
echo 'export NVM_DIR="$HOME/.nvm"' >> ~/.zshrc
echo '[ -s "$(brew --prefix nvm)/nvm.sh" ] && . "$(brew --prefix nvm)/nvm.sh"' >> ~/.zshrc
source ~/.zshrc

# clang-format on PATH (llvm is keg-only)
echo 'export PATH="$(brew --prefix llvm@18)/bin:$PATH"' >> ~/.zshrc
source ~/.zshrc
clang-format --version
```

### 9.2 Clone and install

```bash
git clone https://github.com/<you>/algorithmic-portfolio-syncer.git
cd algorithmic-portfolio-syncer

# Node 22.11.0
nvm install 22.11.0
nvm use 22.11.0
node --version   # v22.11.0
npm --version    # 10.9.0

# Server dependencies
npm install --prefix server

# Python analyzer virtualenv
python3.12 -m venv analyzer/.venv
source analyzer/.venv/bin/activate
pip install --upgrade pip
pip install -r analyzer/requirements.txt -r analyzer/requirements-dev.txt
pip install -e analyzer
deactivate
```

### 9.3 Configure environment

```bash
cp .env.example .env

# Generate a strong shared secret and write it into .env (macOS sed syntax)
SECRET=$(openssl rand -hex 32)
sed -i '' "s|^SERVER_SHARED_SECRET=.*|SERVER_SHARED_SECRET=${SECRET}|" .env

# Now edit .env: set GITHUB_TOKEN, GITHUB_OWNER, GITHUB_REPO, commit author, EXTENSION_ID
code .env
```

### 9.4 Migrate and run

```bash
# Create / upgrade the SQLite schema
npm run migrate --prefix server

# Verify the GitHub token and repo access before the first real sync
npm run verify:github --prefix server

# Start the sync server (watch mode for development)
npm run dev --prefix server
# Production-style run:
# npm start --prefix server

# In another terminal, health check
curl -s http://127.0.0.1:4310/api/v1/health | python3 -m json.tool
```

### 9.5 Load the browser extension

```bash
# Open Chrome's extension page, then:
open -a "Google Chrome" "chrome://extensions"
```

1. Toggle **Developer mode** (top right).
2. Click **Load unpacked** and select the `extension/` directory.
3. Copy the generated **Extension ID** into `EXTENSION_ID` in `.env`, then restart the server.
4. Open the extension **Options** page and enter the server URL (`http://127.0.0.1:4310`) and the same `SERVER_SHARED_SECRET`.
5. Submit an accepted solution on LeetCode and check the popup and your GitHub repo.

### 9.6 Root convenience scripts (defined in root `package.json`)

| Command | Action |
|---|---|
| `npm run dev` | Start server in watch mode (`node --watch`) |
| `npm run migrate` | Apply SQLite migrations |
| `npm test` | Run **all** tests (Node + Python) |
| `npm run lint` | ESLint (flat config) for server and extension |
| `npm run format` | Prettier for JS/HTML/CSS/JSON/MD |
| `npm run analyzer:test` | Python tests only |

### 9.7 Optional: run as a background service (Phase 6)

```bash
cp deploy/macos/com.aps.syncer.plist ~/Library/LaunchAgents/
# Edit WorkingDirectory and node path inside the plist first
launchctl load ~/Library/LaunchAgents/com.aps.syncer.plist
launchctl list | grep com.aps.syncer
# Stop: launchctl unload ~/Library/LaunchAgents/com.aps.syncer.plist
```

---

## 10. GitHub Token Configuration

### 10.1 Create the portfolio repository

1. Create a new **empty** repo, e.g. `cp-portfolio` (private or public).
2. Initialize it with a README so the default branch exists (the Contents API cannot create the first commit on an empty repo).

### 10.2 Create a fine-grained personal access token

1. GitHub → **Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token**.
2. **Resource owner:** your user. **Repository access:** *Only select repositories* → pick the portfolio repo.
3. **Repository permissions:** `Contents: Read and write` and `Metadata: Read-only`. Nothing else.
4. Set an expiration (90 days recommended) and calendar a rotation reminder.
5. Paste the token into `.env` as `GITHUB_TOKEN`.

### 10.3 Verify

```bash
# Replace values or `source .env` first
curl -s -H "Authorization: Bearer $GITHUB_TOKEN" \
        -H "X-GitHub-Api-Version: 2022-11-28" \
        https://api.github.com/repos/$GITHUB_OWNER/$GITHUB_REPO | python3 -c "import sys,json; d=json.load(sys.stdin); print(d.get('full_name'), d.get('permissions'))"
```

`permissions.push` must be `true`.

### 10.4 Local Git identity (for developing this project itself)

```bash
git config --global user.name  "Ada Lovelace"
git config --global user.email "ada@example.com"
# Optional: store credentials in macOS Keychain
git config --global credential.helper osxkeychain
```

> The token is read **only** from the environment. It must never be stored in SQLite, the extension, logs, or committed files.

---

## 11. Architecture Rules

1. **Layering (server):** `routes → controllers → services → repositories`. Dependencies flow downward only. Controllers contain no business logic; services contain no Express objects; repositories contain no business rules.
2. **Single config entry:** only `server/src/config.js` reads `process.env`. Everything else imports `config`.
3. **Single SQL boundary:** SQL strings exist **only** in `server/migrations/*.sql` and `server/src/repositories/*.js`, always as parameterized prepared statements (`db.prepare(...).run(params)`).
4. **Single GitHub boundary:** only `github.service.js` imports `@octokit/rest`.
5. **Process boundary for LLM:** Python is invoked via `child_process.spawn` with JSON over stdio. No HTTP server in Python, no shared database.
6. **Idempotency first:** every pipeline step must be safe to re-run for the same job.
7. **Fail-soft enhancements:** formatting and complexity analysis may fail without blocking the commit. Only validation, dedupe, and GitHub write are fatal.
8. **Pure rendering:** `render.service.js` is pure (input → string) and unit-tested with snapshot-style assertions.
9. **Extension isolation:** page-world code (`injected/`) can only `postMessage`. Only the service worker talks to the local server. Content scripts never hold the shared secret.
10. **Platform adapters:** each platform lives in its own file and outputs the canonical payload. Server code is platform-agnostic except for path building in `utils/paths.js`.
11. **Validation at every boundary:** Zod on server input, Pydantic on analyzer I/O, strict JSON parse of LLM output.
12. **Observability:** structured `pino` logs with a `jobId` / `submissionId` on every line. Redact `authorization`, `x-aps-secret`, `GITHUB_TOKEN`, `ANTHROPIC_API_KEY`, and `code*` fields.
13. **Errors:** throw `AppError(code, httpStatus, message)`; only `error-handler.js` serializes errors to HTTP.
14. **Async style:** `async/await` only; no callbacks, no unhandled promises. Named exports only (no default exports) on the server.
15. **Naming:** files `kebab-case.js`, functions `camelCase`, constants `UPPER_SNAKE_CASE`, SQL columns `snake_case`, JSON API fields `camelCase`, Python `snake_case` per PEP 8.
16. **Extension manifest:** Manifest V3 only; minimum permissions; host permissions restricted to `https://leetcode.com/*`, `https://codeforces.com/*`, and `http://127.0.0.1:4310/*`.

---

## 12. Do's and Don'ts

### Do

- **Do** put every new file in the location defined in [§3](#3-directory-tree).
- **Do** write or update a test for every behavior change, and run `npm test` before declaring a task done.
- **Do** use Zod schemas for all new request bodies and Pydantic models for analyzer I/O.
- **Do** use parameterized prepared statements for all database access.
- **Do** keep the server bound to `127.0.0.1`.
- **Do** add a new migration file (`00N_name.sql`) for any schema change. Never edit an applied migration.
- **Do** use the fixtures in `server/tests/fixtures/` and mock Octokit and the LLM in tests.
- **Do** make GitHub writes idempotent by looking up the existing blob SHA first.
- **Do** keep prompts versioned in `analyzer/src/analyzer/prompts.py` and bump `ANALYZER_PROMPT_VERSION` when they change.
- **Do** update this README when you change structure, versions, env keys, or endpoints.

### Don't

- **Don't** add a UI framework, CSS framework, bundler, or TypeScript to the extension. It is vanilla HTML/CSS/JS by design.
- **Don't** install new dependencies without adding them (with exact versions) to [§2](#2-strict-tech-stack) in the same change.
- **Don't** write raw SQL outside `migrations/` and `repositories/`, and **never** concatenate user input into SQL.
- **Don't** call `process.env` outside `config.js`.
- **Don't** store, log, or commit secrets: `.env`, GitHub tokens, API keys, or the shared secret.
- **Don't** log submitted source code at `info` level or above.
- **Don't** force-push, delete files, or rewrite history in the portfolio repo.
- **Don't** call the LLM synchronously inside an HTTP request handler. Always go through the queue.
- **Don't** let analyzer failure, formatter failure, or a missing license block a commit.
- **Don't** have the extension call GitHub or any third-party API directly.
- **Don't** hard-code the model name, repo, branch, or ports. Use env variables.
- **Don't** commit `server/data/*.sqlite`, `analyzer/.venv/`, or `node_modules/`.
- **Don't** use `eval`, `innerHTML` with untrusted data, or inline scripts in extension pages (MV3 CSP).
- **Don't** auto-submit, modify, or interact with platform pages beyond reading submission results.

---

## 13. Test Verification

### The one command

```bash
npm test
```

From the repository root. It runs the Node suite, then the Python suite, and exits non-zero if either fails. An AI assistant or developer **must run this after every change** and report the result.

Root `package.json` scripts that back it:

```json
{
  "scripts": {
    "test": "npm run test:server && npm run analyzer:test",
    "test:server": "npm test --prefix server",
    "analyzer:test": "analyzer/.venv/bin/python -m pytest analyzer/tests -q"
  }
}
```

and in `server/package.json`:

```json
{
  "scripts": {
    "test": "NODE_ENV=test node --test --test-reporter=spec \"tests/**/*.test.js\""
  }
}
```

### Individual suites

```bash
npm test --prefix server                                   # Node unit + integration
node --test server/tests/unit/render.service.test.js       # a single Node test file
analyzer/.venv/bin/python -m pytest analyzer/tests -q      # Python only
analyzer/.venv/bin/python -m pytest analyzer/tests/test_parse.py -q
```

### Required test coverage by area

| Area | Type | Must verify |
|---|---|---|
| `normalize.js` | Unit (Node) | LeetCode and Codeforces fixtures map to the canonical payload |
| `ingest.service` | Integration (in-memory SQLite `:memory:`) | New → queued; same submission id → duplicate; same code hash → duplicate |
| `submissions.routes` | Integration (supertest) | 401 without secret, 422 on bad payload, 202 on valid, 200 on duplicate |
| `formatter.service` | Unit | Formats sample C++/Python; fails open when binary missing |
| `render.service` | Unit | File header, README table, commit message exact output |
| `github.service` | Unit (Octokit mocked) | Create vs update path, SHA lookup, 401/404 mapping |
| `pipeline.service` | Integration | Happy path; analyzer failure still commits; GitHub failure retries then fails |
| `analyzer parse/prompts` | Unit (pytest) | Rejects malformed LLM JSON, enforces `O(...)` pattern, repair retry |
| `analyzer CLI` | Unit (pytest) | Stdin → stdout contract with a fake LLM client |

> Tests must **never** hit the real GitHub or LLM APIs. Use `SYNC_DRY_RUN=true`, mocked Octokit, and a fake LLM client. Real-network smoke tests live behind `npm run smoke` and are excluded from `npm test`.

### Definition of done for any change

1. `npm test` passes.
2. `npm run lint` passes.
3. New or changed behavior has tests.
4. README sections affected are updated.

---

## 14. Step-by-Step Development Roadmap

Each phase has a clear goal, tasks, and an **exit check**. Do not start the next phase until the exit check passes.

### Phase 0: Repository scaffolding (0.5 day)

**Goal:** an empty but runnable skeleton.

- [x] Create the directory tree from §3, `.gitignore`, `.editorconfig`, `.nvmrc`, `.python-version`.
- [x] Root `package.json` with scripts from §9.6; `server/package.json` with pinned deps.
- [x] `.env.example` from §8; ESLint + Prettier configs.
- [x] Python `pyproject.toml` (black, pytest) and `requirements*.txt` with pinned versions.

**Exit check:** `npm install --prefix server`, `npm test` runs (even with placeholder tests) and exits 0.

### Phase 1: Server foundation + database (1 day)

**Goal:** a secured local server with persistence.

- [x] `config.js` (Zod), `logger.js` (pino with redaction), `app.js`, `index.js`.
- [x] Middleware: `auth.js`, `cors.js`, `validate.js`, `error-handler.js`.
- [x] `db.js`, `migrate.js`, migrations `001` and `002`.
- [x] `GET /health`.
- [x] Tests for config validation, auth, and migrations.

**Exit check:** `npm run migrate` creates all tables; `curl /health` returns `ok`; requests without the secret get `401`.

### Phase 2: Ingest + dedupe (1 day)

**Goal:** accept canonical payloads and never double-process.

- [x] `submission.schema.js`, repositories, `ingest.service.js`.
- [x] `POST /submissions`, `GET /submissions/recent`, `GET /submissions/:id`.
- [x] Fixtures for LeetCode and Codeforces payloads.

**Exit check:** integration tests prove duplicate submission id and duplicate code hash both return `200 duplicate` and create no new job.

### Phase 3: GitHub sync pipeline (1.5 days)

**Goal:** a queued job becomes a real commit.

- [x] `github.service.js` (`verifyAccess`, `upsertFile`), `render.service.js`, `utils/paths.js`.
- [x] `queue.service.js` with retry/backoff and restart recovery.
- [x] `pipeline.service.js` (format step stubbed pass-through), `POST /github/verify`, `POST /sync/:id/retry`.
- [x] Dry-run mode.

**Exit check:** `curl`-posting a fixture payload creates `leetcode/0001-two-sum/solution.cpp` in the real portfolio repo with the expected commit message; reposting does nothing.

### Phase 4: Formatting (0.5 day)

**Goal:** clean, consistent code in the portfolio.

- [x] `formatter.service.js` for `clang-format` and `black` with timeouts and fail-open behavior.
- [x] Tool availability reported in `/health`.

**Exit check:** unformatted C++ and Python fixtures come out formatted in the commit; removing `clang-format` from `PATH` still produces a commit with a warning log.

### Phase 5: Browser extension MVP (2.5 days)

**Goal:** real submissions flow end to end.

- [x] `manifest.json` (MV3), service worker, `shared/constants.js`, `shared/normalize.js`.
- [x] LeetCode interceptor (MAIN world), `leetcode.js`, `bridge.js`; success gate on `SUCCESS` + `Accepted`.
- [x] `codeforces.js` detector for `Accepted` verdicts.
- [x] Popup (status, last 10 syncs, pause toggle, retry) and Options page (URL + secret).
- [x] Fixture-based tests of `normalize.js` and the success-gate logic run under `node:test`.

**Exit check (manual E2E):** submit an accepted C++ and Python solution on LeetCode and one on Codeforces; each yields exactly one GitHub commit, and popup shows the commit link.

### Phase 6: Premium complexity analysis (2 days)

**Goal:** LLM annotations without risking the core flow.

- [x] Python package: `models.py`, `prompts.py`, `llm_client.py`, `parse.py`, `__main__.py`.
- [x] `analyzer.service.js`, `analyses.repo.js`, `license.service.js` (format check stub), daily call limit.
- [x] Render header comment + README complexity table + disclaimer.
- [x] Caching by `code_hash` and `prompt_version`.

**Exit check:** with `PREMIUM_ENABLED=true`, a solution commits with a complexity header; with an invalid API key, the commit still succeeds and `analysis_status = 'failed'`.

### Phase 7: Hardening and polish (2 days)

**Goal:** reliable daily use.

- [x] Atomic multi-file commit (solution + README) via the Git Data API (blobs → tree → commit → ref update).
- [x] Auto-updating root `README.md` index (solved counts by platform and difficulty).
- [x] `launchd` plist and install instructions.
- [x] Rate-limit handling (`Retry-After`), better error messages in the popup.
- [x] Optional: Firefox build via `browser_specific_settings`, backfill import tool.

**Exit check:** laptop reboot → server auto-starts → submission syncs with no manual steps.

### Phase 8: Release (0.5 day)

- [x] Tag `v0.1.0` (MVP) / `v0.2.0` (premium), write CHANGELOG.
- [x] Final pass on this README so it matches the code.

**Estimated total:** roughly 11 to 12 focused developer days.

---

## 15. Security and Privacy Notes

- **Loopback only.** The server must refuse to start if `SERVER_HOST` is not `127.0.0.1` or `::1`.
- **Shared secret.** Every request must carry `X-APS-Secret`; compare with `crypto.timingSafeEqual`.
- **CORS.** Allow only `chrome-extension://${EXTENSION_ID}`; reject all other origins including web pages that try to reach `localhost`.
- **Least-privilege token.** Fine-grained PAT scoped to one repo with Contents read/write only.
- **Data sent to the LLM.** Only your own submitted source and problem title/slug go to the provider when premium is enabled. Make this explicit in the Options page.
- **No telemetry.** The extension and server never phone home.
- **Log redaction.** Secrets and source code are redacted from logs.
- **Terms of service.** The extension is read-only and observes pages you are already using. Review LeetCode and Codeforces terms before publishing the extension publicly, and consider the portfolio repo's visibility, since some contests restrict sharing solutions during active rounds.

---

## 16. Known Risks and Open Questions

| Risk / Question | Mitigation or decision |
|---|---|
| LeetCode/Codeforces change internal endpoints or DOM | Isolate in `extension/content` and `extension/injected`; fixture tests; version-tag detectors |
| Codeforces code retrieval can require extra requests and may be rate limited | Fetch once per accepted submission with a delay and a single retry |
| MV3 service worker can be suspended mid-request | Keep the handler short; the server is the durable queue, so the extension only needs to deliver the payload (retry via `chrome.alarms` if the server was offline) |
| `clang-format` style mismatch for competitive-programming macros/templates | Allow `CLANG_FORMAT_STYLE` override and a repo-level `.clang-format` in the portfolio repo (Post-MVP) |
| LLM complexity can be wrong | Show confidence, disclaimer, and never present it as verified |
| Real license/billing for "premium" | Out of scope; the local flag is a placeholder to be replaced by a proper entitlement system later |
| Contest-time solution sharing rules | Add an optional `SYNC_DELAY_AFTER_CONTEST_MINUTES` in a later release |

---

*Last updated: 2026-11-04. When you change anything described above, update this file in the same commit.*

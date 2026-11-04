# Changelog

All notable changes to the Algorithmic Portfolio Syncer project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [0.2.0] - 2026-11-04

### Added
- **LLM Complexity Analysis (Premium):** Python analyzer worker powered by Anthropic's Claude models (`models.py`, `prompts.py`, `llm_client.py`, `parse.py`).
- **Header & README Complexity Annotations:** Worst-case time and space complexity injected as comment headers in solution files and structured Markdown tables in problem `README.md` files with disclaimer.
- **Analysis Caching & Cost Guardrails:** SQLite persistence keyed by `(code_hash, language, prompt_version)`, daily API call limits (`LLM_DAILY_CALL_LIMIT`), and strict 20s timeouts.
- **Fail-Open Architecture:** LLM errors, rate limits, or invalid API keys never block code synchronization (`analysis_status = 'failed'`).
- **Atomic Multi-File Commits:** GitHub Git Data API integration (`commitFiles`) bundling solution, problem README, and root index into a single atomic Git commit.
- **Live Portfolio Root Index:** Auto-generated root `README.md` in the portfolio repository featuring solved statistics (LeetCode Easy/Medium/Hard, Codeforces) and an indexed catalog of problems.
- **macOS launchd Daemon:** `com.aps.syncer.plist` and `deploy/macos/install.sh` for auto-starting the local sync server on laptop boot.
- **Cross-Browser Extension Support:** Added `browser_specific_settings` in `manifest.json` for Firefox compatibility.
- **Backfill Import Tool:** CLI utility (`npm run backfill`) to ingest past submissions from JSON archives.

---

## [0.1.0] - 2026-11-04

### Added
- **Manifest V3 Chrome Extension:** Content scripts, MAIN-world interceptor for LeetCode, and status detector for Codeforces capturing `Accepted` verdicts.
- **Local Express Sync Server:** Secured HTTP service on `127.0.0.1:4310` requiring timing-safe `X-APS-Secret` authentication.
- **Durable Persistence:** SQLite schema tracking problems, submissions, sync jobs, and migrations using WAL mode.
- **Deduplication Engine:** Multi-level deduplication blocking repeated platform submissions and identical code hashes.
- **Automatic Code Formatting:** Fail-open formatting for C++ (`clang-format`) and Python (`black`).
- **GitHub Synchronization:** Auto-creation of solution files and problem `README.md` with runtime and memory percentile stats.
- **Extension UI:** Dark-mode popup displaying server status, recent syncs, commit links, pause/resume, and retry button; Options page with connection testing diagnostics.

import path from "node:path";
import { spawn } from "node:child_process";
import { config } from "../config.js";
import { logger } from "../logger.js";
import { resolveBinaryPath } from "./formatter.service.js";
import { isPremiumActive } from "./license.service.js";
import {
  getAnalysisByCodeHash,
  saveAnalysis,
  getDailyLlmUsage,
  incrementDailyLlmUsage,
} from "../repositories/analyses.repo.js";

export async function analyzeCode({ language, code, problemTitle, problemSlug, codeHash }, db) {
  if (!isPremiumActive()) {
    logger.debug("Premium analysis skipped: license not active or premium disabled");
    return { status: "not_requested", analysis: null };
  }

  const promptVersion = config.ANALYZER_PROMPT_VERSION || "v1";

  // 1. Check cache by code_hash, language, and prompt_version
  if (db && codeHash) {
    try {
      const cached = getAnalysisByCodeHash(db, { codeHash, language, promptVersion });
      if (cached) {
        logger.info({ codeHash, promptVersion }, "Found cached complexity analysis in SQLite");
        return { status: "succeeded", analysis: cached, cached: true };
      }
    } catch (cacheErr) {
      logger.warn({ err: cacheErr.message }, "Error reading analysis cache");
    }
  }

  // 2. Check daily LLM call limit
  if (db) {
    try {
      const currentUsage = getDailyLlmUsage(db);
      if (currentUsage >= config.LLM_DAILY_CALL_LIMIT) {
        logger.warn(
          { currentUsage, limit: config.LLM_DAILY_CALL_LIMIT },
          "LLM daily call limit reached - skipping analysis"
        );
        return { status: "skipped", reason: "daily_limit_reached", analysis: null };
      }
    } catch (limitErr) {
      logger.warn({ err: limitErr.message }, "Error checking LLM daily usage");
    }
  }

  // 3. Resolve Python binary path
  const pythonBin = resolveBinaryPath(config.PYTHON_BIN);
  if (!pythonBin) {
    logger.warn(
      { configured: config.PYTHON_BIN },
      "Python binary not found for analyzer - skipping analysis"
    );
    return { status: "failed", reason: "python_bin_not_found", analysis: null };
  }

  // Find repo root directory for running python -m analyzer
  const repoRoot = path.resolve(import.meta.dirname, "../../../");

  const inputPayload = JSON.stringify({
    language,
    problemTitle,
    problemSlug,
    code,
    promptVersion,
  });

  const timeoutMs = (config.LLM_TIMEOUT_SECONDS ? config.LLM_TIMEOUT_SECONDS + 5 : 25) * 1000;

  return new Promise((resolve) => {
    let stdoutData = "";
    let stderrData = "";
    let isSettled = false;

    const child = spawn(pythonBin, ["-m", "analyzer"], {
      cwd: repoRoot,
      stdio: ["pipe", "pipe", "pipe"],
      env: {
        ...process.env,
        PYTHONPATH: path.join(repoRoot, "analyzer/src"),
        ANTHROPIC_API_KEY: config.ANTHROPIC_API_KEY,
        LLM_MODEL: config.LLM_MODEL,
        LLM_MAX_TOKENS: String(config.LLM_MAX_TOKENS),
        LLM_TIMEOUT_SECONDS: String(config.LLM_TIMEOUT_SECONDS),
      },
    });

    const timer = setTimeout(() => {
      if (!isSettled) {
        isSettled = true;
        child.kill("SIGKILL");
        logger.warn({ timeoutMs }, "Analyzer subprocess timed out; skipping analysis (fail-open)");
        resolve({ status: "failed", reason: "timeout", analysis: null });
      }
    }, timeoutMs);

    child.stdout.on("data", (chunk) => {
      stdoutData += chunk.toString("utf-8");
    });

    child.stderr.on("data", (chunk) => {
      stderrData += chunk.toString("utf-8");
    });

    child.on("error", (err) => {
      if (!isSettled) {
        isSettled = true;
        clearTimeout(timer);
        logger.warn(
          { err: err.message },
          "Error spawning analyzer subprocess; skipping analysis (fail-open)"
        );
        resolve({ status: "failed", reason: err.message, analysis: null });
      }
    });

    child.on("close", (exitCode) => {
      if (isSettled) return;
      isSettled = true;
      clearTimeout(timer);

      if (stderrData.trim()) {
        logger.debug({ stderr: stderrData.trim() }, "Analyzer stderr output");
      }

      try {
        const parsed = JSON.parse(stdoutData.trim());

        if (exitCode === 0 && parsed.ok) {
          // Increment daily usage
          if (db) {
            try {
              incrementDailyLlmUsage(db);
            } catch (incErr) {
              logger.warn({ err: incErr.message }, "Failed to increment daily usage");
            }
          }

          const analysisRecord = {
            codeHash,
            language,
            timeComplexity: parsed.timeComplexity,
            spaceComplexity: parsed.spaceComplexity,
            explanation: parsed.explanation,
            confidence: parsed.confidence,
            model: parsed.model || config.LLM_MODEL,
            promptVersion,
          };

          // Save to SQLite cache
          if (db && codeHash) {
            try {
              saveAnalysis(db, analysisRecord);
            } catch (saveErr) {
              logger.warn({ err: saveErr.message }, "Failed to cache analysis in SQLite");
            }
          }

          logger.info(
            {
              timeComplexity: analysisRecord.timeComplexity,
              spaceComplexity: analysisRecord.spaceComplexity,
            },
            "Complexity analysis succeeded"
          );
          resolve({ status: "succeeded", analysis: analysisRecord });
        } else {
          logger.warn(
            { exitCode, error: parsed.message || parsed.errorCode },
            "Analyzer reported failure"
          );
          resolve({
            status: "failed",
            reason: parsed.errorCode || "ANALYSIS_FAILED",
            message: parsed.message,
            analysis: null,
          });
        }
      } catch (parseErr) {
        logger.warn(
          { err: parseErr.message, stdout: stdoutData.slice(0, 200) },
          "Failed to parse analyzer output as JSON"
        );
        resolve({
          status: "failed",
          reason: "JSON_PARSE_ERROR",
          analysis: null,
        });
      }
    });

    // Write input and close stdin
    child.stdin.write(inputPayload);
    child.stdin.end();
  });
}

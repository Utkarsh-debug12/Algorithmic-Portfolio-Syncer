import { getDb } from "../repositories/db.js";
import {
  upsertProblem,
  findSubmissionByPlatformAndId,
  findSubmissionByCodeHash,
  insertSubmission,
  getSubmissionById as repoGetSubmissionById,
  getRecentSubmissions as repoGetRecentSubmissions,
} from "../repositories/submissions.repo.js";
import { createSyncJob } from "../repositories/sync-jobs.repo.js";
import { queueService } from "./queue.service.js";
import { computeCodeHash } from "../utils/hash.js";
import { AppError } from "../utils/errors.js";
import { logger } from "../logger.js";

const SUPPORTED_LANGUAGES = new Set(["cpp", "python"]);

export function ingestSubmission(payload, db = getDb()) {
  const { platform, platformSubmissionId, problem, language, code, result, submittedAt } = payload;

  const normalizedLang = language.toLowerCase().trim();
  if (!SUPPORTED_LANGUAGES.has(normalizedLang)) {
    throw new AppError(
      "UNSUPPORTED_LANGUAGE",
      422,
      `Language '${language}' is not supported. Only 'cpp' and 'python' are supported.`
    );
  }

  const codeHash = computeCodeHash(code);

  const transaction = db.transaction(() => {
    // 1. Ensure problem exists / is upserted
    const problemId = upsertProblem(db, {
      platform,
      problemKey: problem.id,
      slug: problem.slug,
      title: problem.title,
      difficulty: problem.difficulty || null,
      url: problem.url,
      tagsJson: JSON.stringify(problem.tags || []),
    });

    // 2. Exact platformSubmissionId duplicate check
    const existingByPlatformId = findSubmissionByPlatformAndId(db, platform, platformSubmissionId);
    if (existingByPlatformId) {
      logger.info(
        {
          platform,
          platformSubmissionId,
          existingSubmissionId: existingByPlatformId.id,
        },
        "Duplicate submission by platform submission ID"
      );
      return {
        status: "duplicate",
        existingSubmissionId: existingByPlatformId.id,
      };
    }

    // 3. Exact codeHash duplicate check on the same problem & language
    const existingByCodeHash = findSubmissionByCodeHash(
      db,
      platform,
      problemId,
      normalizedLang,
      codeHash
    );
    if (existingByCodeHash) {
      logger.info(
        {
          platform,
          problemId,
          language: normalizedLang,
          existingSubmissionId: existingByCodeHash.id,
        },
        "Duplicate submission by identical code hash"
      );
      return {
        status: "duplicate",
        existingSubmissionId: existingByCodeHash.id,
      };
    }

    // 4. Insert new submission
    const submissionId = insertSubmission(db, {
      problemId,
      platform,
      platformSubmissionId,
      language: normalizedLang,
      codeHash,
      codeRaw: code,
      runtimeMs: result?.runtimeMs ?? null,
      memoryMb: result?.memoryMb ?? null,
      runtimePercentile: result?.runtimePercentile ?? null,
      memoryPercentile: result?.memoryPercentile ?? null,
      submittedAt: submittedAt || new Date().toISOString(),
      status: "queued",
    });

    // 5. Create associated sync job
    const jobId = createSyncJob(db, {
      submissionId,
      status: "queued",
      analysisStatus: "not_requested",
    });

    logger.info(
      { submissionId, jobId, platform, problemKey: problem.id },
      "New submission ingested and queued for sync"
    );

    return {
      status: "queued",
      submissionId,
      jobId,
    };
  });

  const ingestResult = transaction();
  if (ingestResult.status === "queued" && ingestResult.jobId) {
    queueService.enqueue(ingestResult.jobId, db);
  }
  return ingestResult;
}

export function getSubmission(id, db = getDb()) {
  const submission = repoGetSubmissionById(db, id);
  if (!submission) {
    throw new AppError("SUBMISSION_NOT_FOUND", 404, `Submission with id ${id} not found`);
  }
  return submission;
}

export function getRecent(limit = 10, db = getDb()) {
  const parsedLimit = Math.max(1, Math.min(100, Number(limit) || 10));
  return repoGetRecentSubmissions(db, parsedLimit);
}

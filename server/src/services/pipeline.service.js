import { getDb } from "../repositories/db.js";
import {
  getSubmissionById,
  updateSubmissionStatus,
  getSyncedProblemsCatalog,
} from "../repositories/submissions.repo.js";
import { getJobById, updateJobStatus } from "../repositories/sync-jobs.repo.js";
import { getSolutionPath, getReadmePath } from "../utils/paths.js";
import {
  renderSolutionFile,
  renderProblemReadme,
  renderCommitMessage,
  renderRootIndexReadme,
} from "../render.service.js";
import { formatCode as defaultFormatCode } from "./formatter.service.js";
import { analyzeCode as defaultAnalyzeCode } from "./analyzer.service.js";
import * as githubService from "./github.service.js";
import { logger } from "../logger.js";

export async function runJob(jobId, dependencies = {}) {
  const db = dependencies.db || getDb();
  const gh = dependencies.githubService || githubService;

  const job = getJobById(db, jobId);
  if (!job) {
    throw new Error(`Job ${jobId} not found`);
  }

  // Update status to running and increment attempt count
  db.prepare(
    `
    UPDATE sync_jobs
    SET status = 'running', attempts = attempts + 1, updated_at = (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
    WHERE id = ?
  `
  ).run(jobId);

  const submission = getSubmissionById(db, job.submission_id);
  if (!submission) {
    throw new Error(`Submission ${job.submission_id} not found for job ${jobId}`);
  }

  db.prepare(
    `
    UPDATE submissions SET status = 'processing' WHERE id = ?
  `
  ).run(submission.id);

  try {
    // 1. Formatting step (clang-format for C++, black for Python; fail-open)
    const formatFn = dependencies.formatCode || defaultFormatCode;
    const formattedCode = await formatFn({
      language: submission.language,
      code: submission.code_raw,
    });

    // 2. Complexity analysis step (Anthropic LLM; fail-open)
    let analysis = null;
    let analysisStatus = "not_requested";
    const analyzeFn = dependencies.analyzeCode || defaultAnalyzeCode;

    try {
      const analysisResult = await analyzeFn(
        {
          language: submission.language,
          code: formattedCode,
          problemTitle: submission.problem_title,
          problemSlug: submission.problem_slug,
          codeHash: submission.code_hash,
        },
        db
      );

      analysis = analysisResult?.analysis || null;
      analysisStatus = analysisResult?.status || "not_requested";
    } catch (analysisErr) {
      logger.warn(
        { err: analysisErr.message, jobId },
        "Non-fatal error running complexity analysis"
      );
      analysisStatus = "failed";
    }

    db.prepare(`UPDATE sync_jobs SET analysis_status = ? WHERE id = ?`).run(analysisStatus, jobId);

    // 3. Determine paths
    const solutionPath = getSolutionPath(
      submission.platform,
      submission.problem_key,
      submission.problem_slug,
      submission.language
    );

    const readmePath = getReadmePath(
      submission.platform,
      submission.problem_key,
      submission.problem_slug
    );

    // 4. Render content
    const solutionContent = renderSolutionFile({
      platform: submission.platform,
      problemKey: submission.problem_key,
      title: submission.problem_title,
      difficulty: submission.problem_difficulty,
      url: submission.problem_url,
      language: submission.language,
      runtimeMs: submission.runtime_ms,
      memoryMb: submission.memory_mb,
      runtimePercentile: submission.runtime_percentile,
      memoryPercentile: submission.memory_percentile,
      code: formattedCode,
      analysis,
    });

    const readmeContent = renderProblemReadme({
      platform: submission.platform,
      problemKey: submission.problem_key,
      title: submission.problem_title,
      difficulty: submission.problem_difficulty,
      url: submission.problem_url,
      language: submission.language,
      runtimeMs: submission.runtime_ms,
      memoryMb: submission.memory_mb,
      runtimePercentile: submission.runtime_percentile,
      memoryPercentile: submission.memory_percentile,
      submittedAt: submission.submitted_at,
      analysis,
    });

    let rootReadmeContent = null;
    try {
      const allProblems = getSyncedProblemsCatalog(db);
      rootReadmeContent = renderRootIndexReadme(allProblems);
    } catch (catalogErr) {
      logger.warn({ err: catalogErr.message }, "Could not generate root index README");
    }

    const commitMessage = renderCommitMessage({
      platform: submission.platform,
      problemKey: submission.problem_key,
      slug: submission.problem_slug,
      language: submission.language,
    });

    // 5. Commit files to GitHub (Atomic multi-file via Git Data API, or fallback to upsertFile)
    let res;
    if (typeof gh.commitFiles === "function") {
      const filesToCommit = [
        { path: solutionPath, content: solutionContent },
        { path: readmePath, content: readmeContent },
      ];
      if (rootReadmeContent) {
        filesToCommit.push({ path: "README.md", content: rootReadmeContent });
      }

      res = await gh.commitFiles({
        files: filesToCommit,
        message: commitMessage,
      });
    } else {
      res = await gh.upsertFile({
        path: solutionPath,
        content: solutionContent,
        message: commitMessage,
      });

      if (!res.skipped) {
        try {
          await gh.upsertFile({
            path: readmePath,
            content: readmeContent,
            message: `docs(${submission.platform}): add README for ${submission.problem_key} ${submission.problem_slug}`,
            allowUpdate: true,
          });
        } catch (readmeErr) {
          logger.warn({ err: readmeErr, jobId }, "Non-fatal error creating problem README");
        }
      }
    }

    if (res.skipped) {
      updateJobStatus(db, jobId, {
        status: "succeeded",
        errorCode: null,
        errorMessage:
          "Skipped: file already exists in repository and SYNC_UPDATE_EXISTING is false",
        repoPath: solutionPath,
        analysisStatus,
      });

      updateSubmissionStatus(db, submission.id, "skipped");

      logger.info(
        { jobId, submissionId: submission.id, repoPath: solutionPath },
        "Submission skipped because file already exists and SYNC_UPDATE_EXISTING=false"
      );

      return {
        status: "skipped",
        repoPath: solutionPath,
      };
    }

    // 7. Record success
    updateJobStatus(db, jobId, {
      status: "succeeded",
      commitSha: res.commitSha,
      commitUrl: res.commitUrl,
      repoPath: solutionPath,
      errorCode: null,
      errorMessage: null,
      nextRunAt: null,
      analysisStatus,
    });

    updateSubmissionStatus(db, submission.id, "synced");

    logger.info(
      { jobId, submissionId: submission.id, commitSha: res.commitSha },
      "Job executed successfully"
    );

    return {
      status: "succeeded",
      commitSha: res.commitSha,
      commitUrl: res.commitUrl,
      repoPath: solutionPath,
    };
  } catch (err) {
    logger.error({ err, jobId, submissionId: submission.id }, "Pipeline execution failed");
    throw err;
  }
}

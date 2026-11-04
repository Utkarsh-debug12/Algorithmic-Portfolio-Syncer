import { getDb } from "./db.js";

export function createSyncJob(
  db = getDb(),
  { submissionId, status = "queued", repoPath = null, analysisStatus = "not_requested" }
) {
  const stmt = db.prepare(`
    INSERT INTO sync_jobs (submission_id, status, repo_path, analysis_status)
    VALUES (?, ?, ?, ?)
  `);
  const info = stmt.run(submissionId, status, repoPath, analysisStatus);
  return info.lastInsertRowid;
}

export function getJobById(db = getDb(), id) {
  const stmt = db.prepare(`SELECT * FROM sync_jobs WHERE id = ?`);
  return stmt.get(id);
}

export function getJobBySubmissionId(db = getDb(), submissionId) {
  const stmt = db.prepare(`SELECT * FROM sync_jobs WHERE submission_id = ?`);
  return stmt.get(submissionId);
}

export function updateJobStatus(
  db = getDb(),
  id,
  {
    status,
    errorCode = null,
    errorMessage = null,
    commitSha = null,
    commitUrl = null,
    repoPath = null,
    nextRunAt = null,
    analysisStatus = null,
  }
) {
  const stmt = db.prepare(`
    UPDATE sync_jobs
    SET
      status = COALESCE(?, status),
      error_code = ?,
      error_message = ?,
      commit_sha = COALESCE(?, commit_sha),
      commit_url = COALESCE(?, commit_url),
      repo_path = COALESCE(?, repo_path),
      next_run_at = ?,
      analysis_status = COALESCE(?, analysis_status),
      updated_at = (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
    WHERE id = ?
  `);
  stmt.run(
    status,
    errorCode,
    errorMessage,
    commitSha,
    commitUrl,
    repoPath,
    nextRunAt,
    analysisStatus,
    id
  );
}

import { getDb } from "./db.js";

export function upsertProblem(
  db = getDb(),
  { platform, problemKey, slug, title, difficulty, url, tagsJson = "[]" }
) {
  const selectStmt = db.prepare(`
    SELECT id, platform, problem_key, slug, title, difficulty, url, tags_json
    FROM problems
    WHERE platform = ? AND problem_key = ?
  `);

  const existing = selectStmt.get(platform, problemKey);
  if (existing) {
    // Optionally update metadata if changed
    const updateStmt = db.prepare(`
      UPDATE problems
      SET slug = ?, title = ?, difficulty = ?, url = ?, tags_json = ?
      WHERE id = ?
    `);
    updateStmt.run(slug, title, difficulty, url, tagsJson, existing.id);
    return existing.id;
  }

  const insertStmt = db.prepare(`
    INSERT INTO problems (platform, problem_key, slug, title, difficulty, url, tags_json)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  const info = insertStmt.run(platform, problemKey, slug, title, difficulty, url, tagsJson);
  return info.lastInsertRowid;
}

export function findSubmissionByPlatformAndId(db = getDb(), platform, platformSubmissionId) {
  const stmt = db.prepare(`
    SELECT * FROM submissions
    WHERE platform = ? AND platform_submission_id = ?
  `);
  return stmt.get(platform, platformSubmissionId);
}

export function findSubmissionByCodeHash(db = getDb(), platform, problemId, language, codeHash) {
  const stmt = db.prepare(`
    SELECT * FROM submissions
    WHERE platform = ? AND problem_id = ? AND language = ? AND code_hash = ?
  `);
  return stmt.get(platform, problemId, language, codeHash);
}

export function insertSubmission(
  db = getDb(),
  {
    problemId,
    platform,
    platformSubmissionId,
    language,
    codeHash,
    codeRaw,
    runtimeMs,
    memoryMb,
    runtimePercentile,
    memoryPercentile,
    submittedAt,
    status = "queued",
  }
) {
  const stmt = db.prepare(`
    INSERT INTO submissions (
      problem_id, platform, platform_submission_id, language,
      code_hash, code_raw, runtime_ms, memory_mb,
      runtime_percentile, memory_percentile, submitted_at, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const info = stmt.run(
    problemId,
    platform,
    platformSubmissionId,
    language,
    codeHash,
    codeRaw,
    runtimeMs,
    memoryMb,
    runtimePercentile,
    memoryPercentile,
    submittedAt,
    status
  );

  return info.lastInsertRowid;
}

export function getSubmissionById(db = getDb(), id) {
  const stmt = db.prepare(`
    SELECT
      s.*,
      p.slug as problem_slug,
      p.title as problem_title,
      p.difficulty as problem_difficulty,
      p.url as problem_url,
      p.problem_key as problem_key,
      p.tags_json as problem_tags_json,
      j.id as job_id,
      j.status as job_status,
      j.attempts as job_attempts,
      j.error_code as job_error_code,
      j.error_message as job_error_message,
      j.commit_sha as job_commit_sha,
      j.commit_url as job_commit_url,
      j.analysis_status as job_analysis_status
    FROM submissions s
    JOIN problems p ON s.problem_id = p.id
    LEFT JOIN sync_jobs j ON j.submission_id = s.id
    WHERE s.id = ?
  `);
  return stmt.get(id);
}

export function getRecentSubmissions(db = getDb(), limit = 10) {
  const stmt = db.prepare(`
    SELECT
      s.id,
      s.platform,
      s.platform_submission_id,
      s.language,
      s.runtime_ms,
      s.memory_mb,
      s.runtime_percentile,
      s.memory_percentile,
      s.submitted_at,
      s.received_at,
      s.status,
      p.problem_key,
      p.slug as problem_slug,
      p.title as problem_title,
      p.difficulty as problem_difficulty,
      p.url as problem_url,
      j.id as job_id,
      j.status as job_status,
      j.commit_sha,
      j.commit_url,
      j.error_code,
      j.error_message
    FROM submissions s
    JOIN problems p ON s.problem_id = p.id
    LEFT JOIN sync_jobs j ON j.submission_id = s.id
    ORDER BY s.received_at DESC
    LIMIT ?
  `);
  return stmt.all(limit);
}

export function updateSubmissionStatus(db = getDb(), id, status) {
  const stmt = db.prepare(`UPDATE submissions SET status = ? WHERE id = ?`);
  stmt.run(status, id);
}

export function getSyncedProblemsCatalog(db = getDb()) {
  const stmt = db.prepare(`
    SELECT
      p.id AS problem_id,
      p.platform,
      p.problem_key,
      p.slug,
      p.title,
      p.difficulty,
      p.url,
      GROUP_CONCAT(DISTINCT s.language) AS languages,
      MAX(s.submitted_at) AS last_solved_at
    FROM problems p
    INNER JOIN submissions s ON s.problem_id = p.id
    WHERE s.status IN ('synced', 'processing')
    GROUP BY p.id
    ORDER BY p.platform ASC, p.problem_key ASC
  `);
  return stmt.all();
}

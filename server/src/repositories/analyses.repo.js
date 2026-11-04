export function getAnalysisByCodeHash(db, { codeHash, language, promptVersion }) {
  const row = db
    .prepare(
      `SELECT id, code_hash, language, time_complexity, space_complexity, explanation, confidence, model, prompt_version, created_at
       FROM analyses
       WHERE code_hash = ? AND language = ? AND prompt_version = ?`
    )
    .get(codeHash, language, promptVersion);

  if (!row) return null;

  return {
    id: row.id,
    codeHash: row.code_hash,
    language: row.language,
    timeComplexity: row.time_complexity,
    spaceComplexity: row.space_complexity,
    explanation: row.explanation,
    confidence: row.confidence,
    model: row.model,
    promptVersion: row.prompt_version,
    createdAt: row.created_at,
  };
}

export function saveAnalysis(
  db,
  {
    codeHash,
    language,
    timeComplexity,
    spaceComplexity,
    explanation,
    confidence,
    model,
    promptVersion,
  }
) {
  const stmt = db.prepare(
    `INSERT INTO analyses (
       code_hash, language, time_complexity, space_complexity, explanation, confidence, model, prompt_version
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (code_hash, language, prompt_version) DO UPDATE SET
       time_complexity = excluded.time_complexity,
       space_complexity = excluded.space_complexity,
       explanation = excluded.explanation,
       confidence = excluded.confidence,
       model = excluded.model,
       created_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')`
  );

  const info = stmt.run(
    codeHash,
    language,
    timeComplexity,
    spaceComplexity,
    explanation,
    confidence,
    model,
    promptVersion
  );

  return info.lastInsertRowid;
}

export function getDailyLlmUsage(db, day = new Date().toISOString().slice(0, 10)) {
  const row = db.prepare(`SELECT call_count FROM llm_usage WHERE day = ?`).get(day);
  return row ? row.call_count : 0;
}

export function incrementDailyLlmUsage(db, day = new Date().toISOString().slice(0, 10)) {
  db.prepare(
    `INSERT INTO llm_usage (day, call_count)
     VALUES (?, 1)
     ON CONFLICT (day) DO UPDATE SET call_count = call_count + 1`
  ).run(day);

  return getDailyLlmUsage(db, day);
}

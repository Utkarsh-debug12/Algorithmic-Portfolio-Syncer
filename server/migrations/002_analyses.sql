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

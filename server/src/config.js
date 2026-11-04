import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import dotenv from "dotenv";
import { z } from "zod";

// Look for .env in current working dir, project root, or ~/.aps/.env
const candidateEnvPaths = [
  path.resolve(process.cwd(), ".env"),
  path.resolve(import.meta.dirname, "../../.env"),
  path.resolve(import.meta.dirname, "../.env"),
  path.resolve(os.homedir(), ".aps/.env"),
];

for (const envPath of candidateEnvPaths) {
  if (fs.existsSync(envPath)) {
    dotenv.config({ path: envPath });
    break;
  }
}

const booleanCoerce = z.preprocess((val) => {
  if (typeof val === "boolean") return val;
  if (typeof val === "string") {
    const lower = val.trim().toLowerCase();
    if (lower === "true" || lower === "1") return true;
    if (lower === "false" || lower === "0") return false;
  }
  return val;
}, z.boolean());

export const configSchema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  SERVER_HOST: z
    .string()
    .refine((host) => host === "127.0.0.1" || host === "::1", {
      message: "SERVER_HOST must be loopback (127.0.0.1 or ::1)",
    })
    .default("127.0.0.1"),
  SERVER_PORT: z.coerce.number().int().positive().default(4310),
  SERVER_SHARED_SECRET: z.string().min(1, "SERVER_SHARED_SECRET is required"),
  EXTENSION_ID: z.string().default("abcdefghijklmnopabcdefghijklmnop"),
  LOG_LEVEL: z.enum(["trace", "debug", "info", "warn", "error"]).default("info"),

  DB_PATH: z.string().default("./server/data/aps.sqlite"),

  GITHUB_TOKEN: z.string().default(""),
  GITHUB_OWNER: z.string().default(""),
  GITHUB_REPO: z.string().default(""),
  GITHUB_BRANCH: z.string().default("main"),
  GITHUB_COMMIT_AUTHOR_NAME: z.string().default("Algorithmic Portfolio Syncer"),
  GITHUB_COMMIT_AUTHOR_EMAIL: z.string().default("syncer@example.com"),

  SYNC_UPDATE_EXISTING: booleanCoerce.default(false),
  SYNC_MAX_ATTEMPTS: z.coerce.number().int().positive().default(3),
  SYNC_DRY_RUN: booleanCoerce.default(false),

  CLANG_FORMAT_BIN: z.string().default("/opt/homebrew/bin/clang-format"),
  CLANG_FORMAT_STYLE: z.string().default("Google"),
  BLACK_BIN: z.string().default("./analyzer/.venv/bin/black"),

  PREMIUM_ENABLED: booleanCoerce.default(false),
  LICENSE_KEY: z.string().default(""),
  PYTHON_BIN: z.string().default("./analyzer/.venv/bin/python"),
  ANTHROPIC_API_KEY: z.string().default(""),
  LLM_MODEL: z.string().default("claude-sonnet-5-5"),
  LLM_MAX_TOKENS: z.coerce.number().int().positive().default(400),
  LLM_TIMEOUT_SECONDS: z.coerce.number().int().positive().default(20),
  LLM_DAILY_CALL_LIMIT: z.coerce.number().int().positive().default(100),
  ANALYZER_PROMPT_VERSION: z.string().default("v1"),
});

export function validateConfig(env = process.env) {
  const result = configSchema.safeParse(env);
  if (!result.success) {
    const formatted = result.error.format();
    throw new Error(`Configuration validation failed: ${JSON.stringify(formatted, null, 2)}`);
  }
  return result.data;
}

export const config = Object.freeze(validateConfig());

import pino from "pino";
import { config } from "./config.js";

export const logger = pino({
  level: config.LOG_LEVEL,
  redact: {
    paths: [
      'req.headers["x-aps-secret"]',
      "req.headers.authorization",
      '["x-aps-secret"]',
      "authorization",
      "GITHUB_TOKEN",
      "ANTHROPIC_API_KEY",
      "code",
      "code_raw",
      "typed_code",
      "*.code",
      "*.code_raw",
      "*.typed_code",
    ],
    censor: "[REDACTED]",
  },
});

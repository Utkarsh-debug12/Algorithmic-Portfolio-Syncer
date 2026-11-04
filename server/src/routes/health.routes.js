import { Router } from "express";
import { config } from "../config.js";
import { getDb } from "../repositories/db.js";
import { isBinaryAvailable } from "../services/formatter.service.js";

export const healthRouter = Router();

healthRouter.get("/health", (req, res) => {
  let dbOk = false;
  try {
    const db = getDb();
    db.prepare("SELECT 1").get();
    dbOk = true;
  } catch {
    dbOk = false;
  }

  const clangFormat = isBinaryAvailable(config.CLANG_FORMAT_BIN);
  const black = isBinaryAvailable(config.BLACK_BIN);
  const python = isBinaryAvailable(config.PYTHON_BIN);

  const isGithubConfigured = Boolean(
    config.GITHUB_TOKEN && config.GITHUB_OWNER && config.GITHUB_REPO
  );

  res.status(200).json({
    ok: dbOk,
    version: "0.2.0",
    tools: {
      clangFormat,
      black,
      python,
    },
    github: isGithubConfigured ? "configured" : "missing",
  });
});

import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { config } from "../config.js";
import { logger } from "../logger.js";

export function resolveBinaryPath(binPath) {
  if (!binPath) return null;

  if (path.isAbsolute(binPath)) {
    return fs.existsSync(binPath) ? binPath : null;
  }

  // If path contains directory separators, try relative resolution
  if (binPath.includes("/") || binPath.includes("\\")) {
    const cwdResolved = path.resolve(process.cwd(), binPath);
    if (fs.existsSync(cwdResolved)) {
      return cwdResolved;
    }

    const repoRootResolved = path.resolve(import.meta.dirname, "../../../", binPath);
    if (fs.existsSync(repoRootResolved)) {
      return repoRootResolved;
    }

    const parentResolved = path.resolve(import.meta.dirname, "../../", binPath);
    if (fs.existsSync(parentResolved)) {
      return parentResolved;
    }

    return null;
  }

  // Look up on PATH
  const envPath = process.env.PATH || "";
  const dirs = envPath.split(path.delimiter);
  for (const dir of dirs) {
    const fullPath = path.join(dir, binPath);
    if (fs.existsSync(fullPath)) {
      return fullPath;
    }
  }

  return null;
}

export function isBinaryAvailable(binPath) {
  return resolveBinaryPath(binPath) !== null;
}

function runProcess(command, args, inputCode, timeoutMs) {
  return new Promise((resolve, reject) => {
    let stdoutData = "";
    let stderrData = "";
    let isSettled = false;

    const child = spawn(command, args, {
      stdio: ["pipe", "pipe", "pipe"],
    });

    const timer = setTimeout(() => {
      if (!isSettled) {
        isSettled = true;
        child.kill("SIGKILL");
        reject(new Error(`Formatter timed out after ${timeoutMs}ms`));
      }
    }, timeoutMs);

    child.on("error", (err) => {
      if (!isSettled) {
        isSettled = true;
        clearTimeout(timer);
        reject(err);
      }
    });

    child.stdout.on("data", (chunk) => {
      stdoutData += chunk;
    });

    child.stderr.on("data", (chunk) => {
      stderrData += chunk;
    });

    child.on("close", (code) => {
      if (!isSettled) {
        isSettled = true;
        clearTimeout(timer);
        if (code === 0) {
          resolve(stdoutData);
        } else {
          reject(new Error(`Formatter exited with code ${code}: ${stderrData.trim()}`));
        }
      }
    });

    child.stdin.on("error", (err) => {
      if (!isSettled) {
        isSettled = true;
        clearTimeout(timer);
        reject(err);
      }
    });

    child.stdin.write(inputCode);
    child.stdin.end();
  });
}

export async function formatCode({
  language,
  code,
  timeoutMs = 10000,
  clangFormatBin = config.CLANG_FORMAT_BIN,
  clangFormatStyle = config.CLANG_FORMAT_STYLE,
  blackBin = config.BLACK_BIN,
}) {
  const normLang = (language || "").toLowerCase().trim();
  if (!code || typeof code !== "string") {
    return code;
  }

  let command;
  let args;

  if (normLang === "cpp") {
    command = resolveBinaryPath(clangFormatBin) || clangFormatBin;
    args = [`--style=${clangFormatStyle}`];
  } else if (normLang === "python") {
    command = resolveBinaryPath(blackBin) || blackBin;
    args = ["-q", "-"];
  } else {
    return code;
  }

  try {
    const formatted = await runProcess(command, args, code, timeoutMs);
    if (formatted && formatted.trim().length > 0) {
      return formatted;
    }
    return code;
  } catch (err) {
    logger.warn(
      { err: err.message, language: normLang, command },
      "Code formatter failed or timed out; failing open with unformatted code"
    );
    return code;
  }
}

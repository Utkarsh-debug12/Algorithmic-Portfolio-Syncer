#!/usr/bin/env node

import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import crypto from "node:crypto";
import readline from "node:readline";

const VERSION = "0.2.1";
const APS_DIR = path.join(os.homedir(), ".aps");
const GLOBAL_ENV_PATH = path.join(APS_DIR, ".env");
const GLOBAL_DB_PATH = path.join(APS_DIR, "aps.sqlite");

// Check if a local .env exists in current working directory or repo root
const localEnvPath = path.resolve(process.cwd(), ".env");
const hasLocalEnv = fs.existsSync(localEnvPath);
const activeEnvPath = hasLocalEnv ? localEnvPath : GLOBAL_ENV_PATH;

const args = process.argv.slice(2);
const command = args[0] || "start";

if (command === "--help" || command === "-h" || command === "help") {
  printHelp();
  process.exit(0);
}

if (command === "--version" || command === "-v" || command === "version") {
  console.log(`algorithmic-portfolio-syncer v${VERSION}`);
  process.exit(0);
}

if (command === "status") {
  await checkStatus();
  process.exit(0);
}

if (command === "init") {
  await runInitWizard();
  process.exit(0);
}

if (command === "verify") {
  await runVerify();
  process.exit(0);
}

if (command === "start") {
  await runStart();
} else {
  console.error(`Unknown command: ${command}`);
  printHelp();
  process.exit(1);
}

function printHelp() {
  console.log(`
🎮 ALGORITHMIC PORTFOLIO SYNCER — LOCAL COMPANION CLI (v${VERSION})

USAGE:
  npx algorithmic-portfolio-syncer [command]
  aps [command]

COMMANDS:
  start           Start the companion server on 127.0.0.1:4310 (default)
  init            Interactive setup wizard to configure GitHub PAT & repository
  verify          Verify GitHub credentials and repository write access
  status          Check if the companion server daemon is currently running
  --help, -h      Display this help menu
  --version, -v   Print version information

STORAGE:
  Config file:    ${activeEnvPath}
  SQLite DB:      ${hasLocalEnv ? "./server/data/aps.sqlite" : GLOBAL_DB_PATH}
`);
}

async function checkStatus() {
  const port = process.env.SERVER_PORT || 4310;
  const host = process.env.SERVER_HOST || "127.0.0.1";
  const url = `http://${host}:${port}/api/v1/health`;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2000);
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);

    if (res.ok) {
      const data = await res.json();
      console.log(`\n✅ Companion server is ONLINE at ${url}`);
      console.log(`   Version: ${data.version}`);
      console.log(`   Tools detected:`);
      console.log(
        `     • clang-format (C++): ${data.tools?.clangFormat ? "Installed" : "Not found"}`
      );
      console.log(`     • black (Python):     ${data.tools?.black ? "Installed" : "Not found"}`);
      console.log(`     • python3:            ${data.tools?.python ? "Installed" : "Not found"}`);
      console.log(`   GitHub Config:        ${data.github}\n`);
      return;
    }
  } catch {
    // offline
  }

  console.log(`\n⭕ Companion server is OFFLINE (could not reach ${url})`);
  console.log(`   Run 'npx algorithmic-portfolio-syncer' to start it.\n`);
}

async function runInitWizard() {
  if (!fs.existsSync(APS_DIR)) {
    fs.mkdirSync(APS_DIR, { recursive: true });
  }

  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  const question = (promptText, defaultVal = "") =>
    new Promise((resolve) => {
      const hint = defaultVal ? ` [${defaultVal}]: ` : ": ";
      rl.question(`${promptText}${hint}`, (answer) => {
        resolve(answer.trim() || defaultVal);
      });
    });

  console.log(`\n🔧 ALGORITHMIC PORTFOLIO SYNCER — SETUP WIZARD`);
  console.log(`   Saving configuration to: ${GLOBAL_ENV_PATH}\n`);

  const secret = await question(
    "1. Shared Secret (X-APS-Secret) [Enter for random]",
    crypto.randomBytes(16).toString("hex")
  );
  const token = await question("2. GitHub Personal Access Token (PAT with 'repo' scope)");
  const owner = await question("3. GitHub Username / Owner (e.g. Octocat)");
  const repo = await question("4. GitHub Repository Name (e.g. leetcode-solutions)");
  const branch = await question("5. Target Branch", "main");
  const authorName = await question("6. Git Commit Author Name", owner || "Portfolio Syncer");
  const authorEmail = await question(
    "7. Git Commit Author Email (Must match GitHub for contribution graph)",
    `${owner || "user"}@users.noreply.github.com`
  );

  const envContent = `# Algorithmic Portfolio Syncer Companion Configuration
NODE_ENV=production
SERVER_HOST=127.0.0.1
SERVER_PORT=4310
SERVER_SHARED_SECRET=${secret}
EXTENSION_ID=*
LOG_LEVEL=info

DB_PATH=${GLOBAL_DB_PATH}

GITHUB_TOKEN=${token}
GITHUB_OWNER=${owner}
GITHUB_REPO=${repo}
GITHUB_BRANCH=${branch}
GITHUB_COMMIT_AUTHOR_NAME=${authorName}
GITHUB_COMMIT_AUTHOR_EMAIL=${authorEmail}

SYNC_UPDATE_EXISTING=false
SYNC_MAX_ATTEMPTS=3
`;

  fs.writeFileSync(GLOBAL_ENV_PATH, envContent, "utf-8");
  rl.close();

  console.log(`\n✅ Configuration saved successfully to ${GLOBAL_ENV_PATH}!`);
  console.log(`\n📋 NEXT STEPS:`);
  console.log(`1. Copy this Shared Secret: \x1b[32m${secret}\x1b[0m`);
  console.log(`2. Paste it in the Chrome Extension Options page under "LOCAL COMPANION SERVER"`);
  console.log(`3. Run \x1b[36mnpx algorithmic-portfolio-syncer\x1b[0m to start the server!\n`);
}

async function runVerify() {
  const { verifyAccess } = await import("../src/services/github.service.js");
  try {
    console.log(`\n🔍 Verifying GitHub credentials...`);
    const res = await verifyAccess();
    console.log(`✅ GitHub Access Verified!`);
    console.log(`   Logged in as: ${res.login}`);
    console.log(`   Repository:   ${res.repo}`);
    console.log(
      `   Push Access:  ${res.canPush ? "YES (Ready to sync)" : "NO (Token lacks write permission)"}\n`
    );
  } catch (err) {
    console.error(`\n❌ Verification failed: ${err.message}\n`);
    process.exit(1);
  }
}

async function runStart() {
  // Ensure ~/.aps directory exists if not running inside repo
  if (!hasLocalEnv && !fs.existsSync(GLOBAL_ENV_PATH)) {
    if (!fs.existsSync(APS_DIR)) {
      fs.mkdirSync(APS_DIR, { recursive: true });
    }

    const generatedSecret = crypto.randomBytes(16).toString("hex");
    const defaultEnv = `# Generated by Algorithmic Portfolio Syncer
NODE_ENV=production
SERVER_HOST=127.0.0.1
SERVER_PORT=4310
SERVER_SHARED_SECRET=${generatedSecret}
EXTENSION_ID=*
DB_PATH=${GLOBAL_DB_PATH}
LOG_LEVEL=info
`;
    fs.writeFileSync(GLOBAL_ENV_PATH, defaultEnv, "utf-8");

    console.log(`
┌─────────────────────────────────────────────────────────────────┐
│     ★ ALGORITHMIC PORTFOLIO SYNCER — LOCAL COMPANION ★          │
├─────────────────────────────────────────────────────────────────┤
│ Server Host:   http://127.0.0.1:4310                            │
│ Shared Secret: \x1b[32m${generatedSecret}\x1b[0m                 │
│ Config File:   ~/.aps/.env                                      │
│ SQLite DB:     ~/.aps/aps.sqlite                                │
├─────────────────────────────────────────────────────────────────┤
│ 👉 Paste this Shared Secret in your Extension Settings page!    │
│    To configure your GitHub token, run:                         │
│    \x1b[36mnpx algorithmic-portfolio-syncer init\x1b[0m                        │
└─────────────────────────────────────────────────────────────────┘
`);
  }

  // If running with global env, ensure DB_PATH default is set
  if (!hasLocalEnv && !process.env.DB_PATH) {
    process.env.DB_PATH = GLOBAL_DB_PATH;
  }

  // Import and run server
  await import("../src/index.js");
}

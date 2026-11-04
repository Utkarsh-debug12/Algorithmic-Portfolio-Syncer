# Algorithmic Portfolio Syncer

<p align="center">
  <img src="https://raw.githubusercontent.com/Utkarsh-debug12/Algorithmic-Portfolio-Syncer/main/extension/icons/icon-128.png" width="96" height="96" alt="Algorithmic Portfolio Syncer Logo" />
</p>

<p align="center">
  <strong>Automatically format and sync your accepted LeetCode & Codeforces solutions to GitHub with AI complexity analysis.</strong>
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/algorithmic-portfolio-syncer"><img src="https://img.shields.io/npm/v/algorithmic-portfolio-syncer.svg?color=cb3837&style=flat-square" alt="npm version" /></a>
  <a href="https://www.npmjs.com/package/algorithmic-portfolio-syncer"><img src="https://img.shields.io/npm/dm/algorithmic-portfolio-syncer.svg?color=blue&style=flat-square" alt="npm downloads" /></a>
  <a href="https://github.com/Utkarsh-debug12/Algorithmic-Portfolio-Syncer/releases"><img src="https://img.shields.io/github/v/release/Utkarsh-debug12/Algorithmic-Portfolio-Syncer?color=success&style=flat-square" alt="GitHub Release" /></a>
  <a href="https://opensource.org/licenses/MIT"><img src="https://img.shields.io/badge/License-MIT-yellow.svg?style=flat-square" alt="License: MIT" /></a>
</p>

---

## ⚡ Quickstart Companion Server

Launch the companion server instantly without manual cloning or dependency setup:

```bash
npx algorithmic-portfolio-syncer
```
> Or install globally: `npm install -g algorithmic-portfolio-syncer` (alias: `aps`)

### CLI Commands:
| Command | Description |
|---|---|
| `npx algorithmic-portfolio-syncer` | Start the local companion server on `127.0.0.1:4310` (default) |
| `npx algorithmic-portfolio-syncer status` | Check if the companion server daemon is currently running |
| `npx algorithmic-portfolio-syncer init` | Interactive setup wizard to configure GitHub PAT & repository |
| `npx algorithmic-portfolio-syncer verify` | Verify GitHub token credentials and repository write permissions |

---

## ✨ Features

- **Real-Time Interception:** Detects *Accepted* C++ and Python submissions on **LeetCode** and **Codeforces** instantly using lightweight in-page hooks.
- **Dual Sync Modes:**
  - 🌐 **Direct In-Browser Sync:** Push code straight from your browser to GitHub using a personal access token. Zero local server or CLI required!
  - 🖥️ **Companion Server Mode:** Route solutions to a local daemon for automated code formatting and AI complexity analysis.
- **Automated Code Formatting:** Formats solutions on the fly using `clang-format` (C++) and `black` (Python) before pushing.
- **AI Complexity Analysis:** Automatically computes Big-O Time & Space complexity with concise explanations powered by Anthropic Claude (fail-open architecture).
- **Atomic Multi-File Commits:** Commits both the formatted solution and an auto-generated problem `README.md` simultaneously via the GitHub Git Data API.
- **Live Portfolio Index:** Dynamically updates your repository root `README.md` with problem category statistics and submission tables.
- **Retro Arcade UI:** Fast, accessible neobrutalist interface with automatic system dark theme detection and manual toggle.

---

## 🚀 Getting Started

You can use Algorithmic Portfolio Syncer in **two ways** depending on your workflow:

### Mode 1: Direct In-Browser Sync (Zero-Setup)

Ideal if you just want instant GitHub synchronization without running a local background process.

1. **Download the Extension:**
   - Download [`extension.zip`](https://github.com/Utkarsh-debug12/Algorithmic-Portfolio-Syncer/releases/latest) from the latest release and unzip it.
2. **Load into Chrome / Chromium:**
   - Open `chrome://extensions`.
   - Enable **Developer mode** (top right toggle).
   - Click **Load unpacked** and select the unzipped `extension` folder.
3. **Configure Options:**
   - Open the extension **Options** page.
   - Select **Direct GitHub Sync**.
   - Enter your **GitHub Username**, **Repository Name**, and a [GitHub Personal Access Token](#-github-token-configuration).
4. **Solve Problems:**
   - Submit an accepted solution on LeetCode or Codeforces—it will be pushed straight to your GitHub repository!

---

### Mode 2: Companion Server Sync (Formatting + AI Analysis)

Ideal if you want your code automatically formatted with `clang-format` / `black` and annotated with Big-O complexity analysis.

1. **Start the Companion Daemon:**
   ```bash
   npx algorithmic-portfolio-syncer
   ```
   *The interactive setup wizard will guide you through configuring your target GitHub repository, token, and optional Claude API key.*

2. **Connect the Extension:**
   - In the extension **Options** page, select **Local Companion Server**.
   - Ensure the server URL is `http://127.0.0.1:4310` and paste the generated `SERVER_SHARED_SECRET`.

---

## 📁 Target Repository Layout

The tool commits solutions directly into your dedicated competitive programming portfolio:

```text
my-portfolio/
├── README.md                          # Live index with statistics & problem table
├── leetcode/
│   └── 0001-two-sum/
│       ├── solution.cpp               # Formatted code with complexity header
│       └── README.md                  # Problem statement, stats, and Big-O breakdown
└── codeforces/
    └── 1352C-k-th-not-divisible-by-n/
        ├── solution.py
        └── README.md
```

#### Example Solution Header:
```cpp
// Platform:    LeetCode
// Problem:     1. Two Sum (Easy)
// URL:         https://leetcode.com/problems/two-sum/
// Language:    C++
// Runtime:     3 ms (beats 98.4%)  Memory: 11.2 MB (beats 74.1%)
// Complexity:  Time O(n) | Space O(n) [LLM-estimated]
// Synced by:   Algorithmic Portfolio Syncer
```

---

## 🔑 GitHub Token Configuration

Create a fine-grained Personal Access Token (PAT) with minimal permissions:

1. Go to **GitHub Settings → Developer Settings → Personal access tokens → [Fine-grained tokens](https://github.com/settings/tokens?type=beta)**.
2. Under **Repository access**, select **Only select repositories** and choose your portfolio repository.
3. Under **Permissions**, grant:
   - **Contents:** `Read and write` (to commit solution files)
   - **Metadata:** `Read-only` (default)
4. Copy the token and paste it into the extension or `.env`.

---

## ⚙️ Environment Configuration

When running from source or the local daemon, configure settings via `.env`:

| Variable | Description | Default |
|---|---|---|
| `SERVER_PORT` | Local companion server port | `4310` |
| `SERVER_SHARED_SECRET` | Secret token between extension and server | `dev-secret-change-me` |
| `GITHUB_TOKEN` | GitHub Fine-grained Personal Access Token | `""` |
| `GITHUB_OWNER` | Your GitHub username or organization | `""` |
| `GITHUB_REPO` | Target portfolio repository name | `cp-portfolio` |
| `GITHUB_BRANCH` | Default target branch | `main` |
| `PREMIUM_ENABLED` | Enable Anthropic Claude Big-O complexity analysis | `false` |
| `ANTHROPIC_API_KEY` | Anthropic API key for complexity analysis | `""` |
| `CLANG_FORMAT_STYLE` | C++ style format (`Google`, `LLVM`, `Mozilla`) | `Google` |

---

## 🛠️ Local Development & Testing

If you want to contribute to the codebase or run tests locally:

### 1. Prerequisites
- **Node.js:** `v22.11.0+`
- **Python:** `3.12+` (for complexity analyzer)
- **Homebrew packages (macOS):** `llvm` (for `clang-format`)

### 2. Setup
```bash
git clone https://github.com/Utkarsh-debug12/Algorithmic-Portfolio-Syncer.git
cd Algorithmic-Portfolio-Syncer

# Install server dependencies
npm install --prefix server

# Setup Python analyzer virtual environment
python3 -m venv analyzer/.venv
source analyzer/.venv/bin/activate
pip install -r analyzer/requirements.txt -r analyzer/requirements-dev.txt
```

### 3. Running Tests
```bash
# Run entire test suite (Node.js unit/integration + Python pytest)
npm test

# Run code style and lint checks
npm run lint
```

---

## 🔒 Security & Privacy

- **Loopback Only:** The local sync server binds strictly to `127.0.0.1` and never accepts external network traffic.
- **Timing-Safe Authentication:** All server requests verify the shared secret with `crypto.timingSafeEqual`.
- **Zero Cloud Storage:** Your GitHub tokens, solutions, and API keys are stored locally on your machine or in browser storage (`chrome.storage.local`).
- **No Third-Party Telemetry:** Algorithmic Portfolio Syncer contains zero analytics, tracking scripts, or remote logging.

---

## 📚 Technical Architecture

For complete database schemas, migration files, queue designs, and module specifications, see the [Architecture Documentation](docs/architecture.md).

---

## 📄 License

Distributed under the [MIT License](LICENSE).

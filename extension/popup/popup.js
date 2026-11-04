import { DEFAULT_CONFIG, STORAGE_KEYS } from "../shared/constants.js";

const statusIndicator = document.getElementById("status-indicator");
const statusText = document.getElementById("status-text");
const pauseBtn = document.getElementById("pause-btn");
const refreshBtn = document.getElementById("refresh-btn");
const syncsList = document.getElementById("syncs-list");
const optionsBtn = document.getElementById("options-btn");

let currentServerUrl = DEFAULT_CONFIG.SERVER_URL;
let currentSecret = DEFAULT_CONFIG.SHARED_SECRET;
let isPaused = false;

optionsBtn.addEventListener("click", () => {
  if (chrome.runtime.openOptionsPage) {
    chrome.runtime.openOptionsPage();
  } else {
    window.open(chrome.runtime.getURL("options/options.html"));
  }
});

refreshBtn.addEventListener("click", () => {
  loadData();
});

pauseBtn.addEventListener("click", async () => {
  pauseBtn.disabled = true;
  const endpoint = isPaused ? "/api/v1/sync/resume" : "/api/v1/sync/pause";
  try {
    const res = await fetch(`${currentServerUrl}${endpoint}`, {
      method: "POST",
      headers: {
        "X-APS-Secret": currentSecret,
      },
    });

    if (res.ok) {
      const data = await res.json();
      isPaused = Boolean(data.paused);
      updatePauseButton();
    }
  } catch (err) {
    console.error("Could not toggle pause:", err);
  } finally {
    pauseBtn.disabled = false;
  }
});

function updatePauseButton() {
  if (isPaused) {
    pauseBtn.textContent = "Resume";
    pauseBtn.className = "action-btn sm secondary";
    statusIndicator.className = "indicator paused";
    statusText.textContent = "Queue Paused";
  } else {
    pauseBtn.textContent = "Pause";
    pauseBtn.className = "action-btn sm";
    statusIndicator.className = "indicator online";
    statusText.textContent = "Server Online";
  }
}

async function retrySync(submissionId) {
  try {
    const res = await fetch(`${currentServerUrl}/api/v1/sync/${submissionId}/retry`, {
      method: "POST",
      headers: {
        "X-APS-Secret": currentSecret,
      },
    });

    if (res.ok) {
      await loadData();
    } else {
      const err = await res.json();
      alert(`Retry failed: ${err.error?.message || res.statusText}`);
    }
  } catch (err) {
    alert(`Could not reach server: ${err.message}`);
  }
}

function formatUserErrorMessage(item) {
  const code = item.error_code || item.errorCode;
  const msg = item.error_message || item.error || "";
  if (code === "GITHUB_FORBIDDEN" || msg.includes("Resource not accessible")) {
    return "GitHub PAT lacks Contents Write permission";
  }
  if (code === "GITHUB_AUTH") {
    return "GitHub token invalid - check settings";
  }
  if (code === "GITHUB_REPO_NOT_FOUND") {
    return "Repository not found";
  }
  if (code === "LLM_RATE_LIMIT") {
    return "Rate limit exceeded (will retry)";
  }
  return msg || code || "";
}

function renderSyncItem(item) {
  const el = document.createElement("div");
  el.className = "sync-item";

  const status = item.job_status || item.status || "queued";
  const title = item.problem_title || item.problemTitle || item.problem_slug || "Problem";
  const platform = item.platform || "leetcode";
  const language = item.language || "cpp";
  const commitUrl = item.commit_url;
  const subId = item.id || item.submissionId;

  let actionHtml = "";
  if (status === "synced" && commitUrl) {
    actionHtml = `<a class="item-link" href="${commitUrl}" target="_blank" rel="noopener">Commit ↗</a>`;
  } else if (status === "failed") {
    actionHtml = `<button class="action-btn sm danger retry-btn" data-id="${subId}">Retry</button>`;
  }

  let errorHtml = "";
  if (status === "failed" || status === "error") {
    const errorText = formatUserErrorMessage(item);
    if (errorText) {
      const fullError = item.error_message || item.error || errorText;
      errorHtml = `<div class="item-error" title="${fullError}">⚠️ ${errorText}</div>`;
    }
  }

  el.innerHTML = `
    <div class="item-top">
      <span class="item-title" title="${title}">${title}</span>
      <span class="item-badge ${status}">${status}</span>
    </div>
    ${errorHtml}
    <div class="item-meta">
      <div class="item-tags">
        <span class="tag">${platform}</span>
        <span class="tag">${language}</span>
      </div>
      <div>${actionHtml}</div>
    </div>
  `;

  const retryButton = el.querySelector(".retry-btn");
  if (retryButton) {
    retryButton.addEventListener("click", () => {
      retrySync(subId);
    });
  }

  return el;
}

async function loadData() {
  const stored = await chrome.storage.local.get([
    STORAGE_KEYS.SERVER_URL,
    STORAGE_KEYS.SHARED_SECRET,
    STORAGE_KEYS.LAST_SYNCS,
  ]);

  currentServerUrl = stored[STORAGE_KEYS.SERVER_URL] || DEFAULT_CONFIG.SERVER_URL;
  currentSecret = stored[STORAGE_KEYS.SHARED_SECRET] || DEFAULT_CONFIG.SHARED_SECRET;

  // 1. Health check
  let isOnline = false;
  try {
    const healthRes = await fetch(`${currentServerUrl}/api/v1/health`);
    if (healthRes.ok) {
      const health = await healthRes.json();
      if (health.ok) {
        isOnline = true;
      }
    }
  } catch {
    isOnline = false;
  }

  if (isOnline) {
    pauseBtn.disabled = false;
    updatePauseButton();

    // 2. Fetch live recent submissions from server
    try {
      const subRes = await fetch(`${currentServerUrl}/api/v1/submissions/recent?limit=10`, {
        headers: {
          "X-APS-Secret": currentSecret,
        },
      });

      if (subRes.ok) {
        const submissions = await subRes.json();
        syncsList.innerHTML = "";
        if (!submissions || submissions.length === 0) {
          syncsList.innerHTML =
            '<div class="empty-state">No submissions yet.<br>Submit an accepted solution on LeetCode or Codeforces to begin!</div>';
        } else {
          for (const item of submissions) {
            syncsList.appendChild(renderSyncItem(item));
          }
        }
        return;
      }
    } catch {
      // Fall through to stored cache
    }
  } else {
    statusIndicator.className = "indicator offline";
    statusText.textContent = "Server Offline";
    pauseBtn.disabled = true;
  }

  // Fallback to local storage history
  const localSyncs = stored[STORAGE_KEYS.LAST_SYNCS] || [];
  syncsList.innerHTML = "";
  if (localSyncs.length === 0) {
    syncsList.innerHTML =
      '<div class="empty-state">No submissions recorded.<br>Check that your local sync server is running.</div>';
  } else {
    for (const item of localSyncs) {
      syncsList.appendChild(renderSyncItem(item));
    }
  }
}

document.addEventListener("DOMContentLoaded", loadData);

import { DEFAULT_CONFIG, STORAGE_KEYS } from "../shared/constants.js";

try {
  const initialTheme = localStorage.getItem("color-scheme");
  if (initialTheme) {
    const metaEl = document.querySelector('meta[name="color-scheme"]');
    if (metaEl) metaEl.content = initialTheme;
  }
} catch {
  // Ignore
}

const pauseBtn = document.getElementById("pause-btn");
const refreshBtn = document.getElementById("refresh-btn");
const syncsList = document.getElementById("syncs-list");
const optionsBtn = document.getElementById("options-btn");
const settingsActionBtn = document.getElementById("settings-action-btn");

const heroMessage = document.getElementById("hero-message");
const heroBell = document.getElementById("hero-bell");
const statServer = document.getElementById("stat-server");
const statSynced = document.getElementById("stat-synced");
const statQueue = document.getElementById("stat-queue");
const syncCountBadge = document.getElementById("sync-count");

const themeBtn = document.getElementById("theme-btn");
const patInfoPopupBtn = document.getElementById("pat-info-popup-btn");
const patModal = document.getElementById("pat-modal");
const closeModalBtn = document.getElementById("close-modal-btn");
const modalGotItBtn = document.getElementById("modal-got-it-btn");
const modalSettingsBtn = document.getElementById("modal-settings-btn");

function openPatModal() {
  if (patModal) {
    patModal.classList.remove("hidden");
  }
}

function closePatModal() {
  if (patModal) {
    patModal.classList.add("hidden");
  }
}

patInfoPopupBtn?.addEventListener("click", openPatModal);
closeModalBtn?.addEventListener("click", closePatModal);
modalGotItBtn?.addEventListener("click", closePatModal);
modalSettingsBtn?.addEventListener("click", () => {
  closePatModal();
  openOptions();
});

patModal?.addEventListener("click", (e) => {
  if (e.target === patModal) {
    closePatModal();
  }
});

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && patModal && !patModal.classList.contains("hidden")) {
    closePatModal();
  }
});

// Fallback compatibility elements
const statusIndicator = document.getElementById("status-indicator");
const statusText = document.getElementById("status-text");

let currentServerUrl = DEFAULT_CONFIG.SERVER_URL;
let currentSecret = DEFAULT_CONFIG.SHARED_SECRET;
let isPaused = false;

function getEffectiveTheme() {
  const meta = document.querySelector('meta[name="color-scheme"]');
  const current = meta?.content || "light dark";
  if (current === "dark") return "dark";
  if (current === "light") return "light";
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function updateThemeButtonIcon() {
  if (!themeBtn) return;
  const isDark = getEffectiveTheme() === "dark";
  themeBtn.textContent = isDark ? "☀️" : "🌙";
  themeBtn.title = isDark ? "Switch to Light Mode" : "Switch to Dark Mode";
}

themeBtn?.addEventListener("click", () => {
  const current = getEffectiveTheme();
  const next = current === "dark" ? "light" : "dark";
  const meta = document.querySelector('meta[name="color-scheme"]');
  if (meta) meta.content = next;
  try {
    localStorage.setItem("color-scheme", next);
  } catch {
    // Ignore storage errors in restricted contexts
  }
  try {
    chrome.storage.local.set({ "color-scheme": next });
  } catch {
    // Ignore storage errors in restricted contexts
  }
  updateThemeButtonIcon();
});

updateThemeButtonIcon();
window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
  const meta = document.querySelector('meta[name="color-scheme"]');
  if (!meta || meta.content === "light dark") {
    updateThemeButtonIcon();
  }
});

function openOptions() {
  if (chrome.runtime.openOptionsPage) {
    chrome.runtime.openOptionsPage();
  } else {
    window.open(chrome.runtime.getURL("options/options.html"));
  }
}

optionsBtn?.addEventListener("click", openOptions);
settingsActionBtn?.addEventListener("click", openOptions);

refreshBtn?.addEventListener("click", () => {
  loadData();
});

pauseBtn?.addEventListener("click", async () => {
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
    if (pauseBtn) pauseBtn.textContent = "RESUME SYNC QUEUE";
    if (statQueue) {
      statQueue.textContent = "PAUSED";
      statQueue.className = "stats-value val-paused";
    }
    if (heroMessage) {
      heroMessage.textContent =
        "SYNC QUEUE IS PAUSED. CLICK RESUME BELOW TO PROCESS PENDING COMMITS.";
    }
    if (statusIndicator) statusIndicator.className = "indicator paused";
    if (statusText) statusText.textContent = "Queue Paused";
  } else {
    if (pauseBtn) pauseBtn.textContent = "PAUSE SYNC QUEUE";
    if (statQueue) {
      statQueue.textContent = "RUNNING";
      statQueue.className = "stats-value val-online";
    }
    if (heroMessage) {
      heroMessage.textContent =
        "AUTOMATIC SYNC IS READY. SOLVE ON LEETCODE OR CODEFORCES TO COMMIT YOUR SOLUTIONS.";
    }
    if (statusIndicator) statusIndicator.className = "indicator online";
    if (statusText) statusText.textContent = "Server Online";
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
    return "PAT lacks Contents Write permission";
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
    actionHtml = `<button class="retry-btn" data-id="${subId}">Retry</button>`;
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
        <span class="tag">${platform.toUpperCase()}</span>
        <span class="tag">${language.toUpperCase()}</span>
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
    STORAGE_KEYS.SYNC_MODE,
    STORAGE_KEYS.GITHUB_TOKEN,
    STORAGE_KEYS.GITHUB_REPO,
  ]);

  currentServerUrl = stored[STORAGE_KEYS.SERVER_URL] || DEFAULT_CONFIG.SERVER_URL;
  currentSecret = stored[STORAGE_KEYS.SHARED_SECRET] || DEFAULT_CONFIG.SHARED_SECRET;

  const hasDirectConfig = Boolean(
    stored[STORAGE_KEYS.GITHUB_TOKEN] && stored[STORAGE_KEYS.GITHUB_REPO]
  );

  // 1. Health check local companion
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
    if (pauseBtn) pauseBtn.disabled = false;
    if (statServer) {
      statServer.textContent = "COMPANION ONLINE";
      statServer.className = "stats-value val-online";
    }
    if (heroBell) heroBell.textContent = "🔔";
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
        if (syncsList) syncsList.innerHTML = "";
        if (syncCountBadge) syncCountBadge.textContent = String(submissions?.length || 0);

        const syncedCount = (submissions || []).filter(
          (s) => s.status === "synced" || s.job_status === "synced"
        ).length;
        if (statSynced) statSynced.textContent = `${syncedCount} PROBLEMS`;

        if (!submissions || submissions.length === 0) {
          if (syncsList) {
            syncsList.innerHTML =
              '<div class="empty-state">NO SUBMISSIONS YET.<br>GET AN ACCEPTED VERDICT ON LEETCODE TO BEGIN!</div>';
          }
        } else {
          for (const item of submissions) {
            syncsList?.appendChild(renderSyncItem(item));
          }
        }
        return;
      }
    } catch {
      // Fall through to stored cache
    }
  } else if (hasDirectConfig) {
    if (pauseBtn) pauseBtn.disabled = false;
    if (statServer) {
      statServer.textContent = "DIRECT GITHUB";
      statServer.className = "stats-value val-online";
    }
    if (statQueue) {
      statQueue.textContent = isPaused ? "PAUSED" : "ACTIVE";
      statQueue.className = isPaused ? "stats-value val-paused" : "stats-value val-online";
    }
    if (heroMessage) {
      heroMessage.textContent = isPaused
        ? "DIRECT SYNC IS PAUSED. CLICK RESUME BELOW TO SYNC SOLUTIONS."
        : "DIRECT GITHUB SYNC ACTIVE. SOLUTIONS COMMIT TO GITHUB ON ACCEPTED VERDICTS.";
    }
    if (heroBell) heroBell.textContent = "🌐";
    if (statusIndicator) statusIndicator.className = "indicator online";
    if (statusText) statusText.textContent = "Direct GitHub";
  } else {
    if (pauseBtn) pauseBtn.disabled = true;
    if (statServer) {
      statServer.textContent = "SETUP REQUIRED";
      statServer.className = "stats-value val-offline";
    }
    if (statQueue) {
      statQueue.textContent = "STOPPED";
      statQueue.className = "stats-value val-offline";
    }
    if (heroMessage) {
      heroMessage.textContent =
        "SETUP REQUIRED: CONFIGURE GITHUB TOKEN IN SETTINGS OR START LOCAL COMPANION.";
    }
    if (heroBell) heroBell.textContent = "⚠️";
    if (statusIndicator) statusIndicator.className = "indicator offline";
    if (statusText) statusText.textContent = "Setup Required";
  }

  // Fallback to local storage history
  const localSyncs = stored[STORAGE_KEYS.LAST_SYNCS] || [];
  if (syncsList) syncsList.innerHTML = "";
  if (syncCountBadge) syncCountBadge.textContent = String(localSyncs.length);

  const syncedCount = localSyncs.filter((s) => s.status === "synced").length;
  if (statSynced) statSynced.textContent = `${syncedCount} PROBLEMS`;

  if (localSyncs.length === 0) {
    if (syncsList) {
      syncsList.innerHTML =
        '<div class="empty-state">NO SUBMISSIONS RECORDED.<br>SUBMIT AN ACCEPTED SOLUTION TO BEGIN!</div>';
    }
  } else {
    for (const item of localSyncs) {
      syncsList?.appendChild(renderSyncItem(item));
    }
  }
}

document.addEventListener("DOMContentLoaded", loadData);

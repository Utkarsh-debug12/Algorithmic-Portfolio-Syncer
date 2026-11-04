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

const form = document.getElementById("settings-form");
const serverUrlInput = document.getElementById("server-url");
const sharedSecretInput = document.getElementById("shared-secret");
const toggleSecretBtn = document.getElementById("toggle-secret");
const testBtn = document.getElementById("test-btn");
const testResults = document.getElementById("test-results");
const toast = document.getElementById("toast");

const resServer = document.getElementById("res-server");
const resDb = document.getElementById("res-db");
const resGithub = document.getElementById("res-github");
const resClang = document.getElementById("res-clang");
const resBlack = document.getElementById("res-black");

const themeBtn = document.getElementById("theme-btn");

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

let isSecretVisible = false;

toggleSecretBtn.addEventListener("click", () => {
  isSecretVisible = !isSecretVisible;
  sharedSecretInput.type = isSecretVisible ? "text" : "password";
  toggleSecretBtn.textContent = isSecretVisible ? "🔒" : "👁";
});

function showToast(message, type = "success") {
  toast.textContent = message;
  toast.className = `toast ${type}`;
  setTimeout(() => {
    toast.className = "toast hidden";
  }, 4000);
}

async function loadSettings() {
  const stored = await chrome.storage.local.get([
    STORAGE_KEYS.SERVER_URL,
    STORAGE_KEYS.SHARED_SECRET,
  ]);

  serverUrlInput.value = stored[STORAGE_KEYS.SERVER_URL] || DEFAULT_CONFIG.SERVER_URL;
  sharedSecretInput.value = stored[STORAGE_KEYS.SHARED_SECRET] || DEFAULT_CONFIG.SHARED_SECRET;
}

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const url = serverUrlInput.value.trim().replace(/\/+$/, "");
  const secret = sharedSecretInput.value.trim();

  await chrome.storage.local.set({
    [STORAGE_KEYS.SERVER_URL]: url,
    [STORAGE_KEYS.SHARED_SECRET]: secret,
  });

  showToast("Settings saved successfully!");
});

testBtn.addEventListener("click", async () => {
  const url = serverUrlInput.value.trim().replace(/\/+$/, "");
  const secret = sharedSecretInput.value.trim();

  testResults.classList.remove("hidden");
  resServer.textContent = "Checking...";
  resServer.className = "badge";
  resDb.textContent = "Checking...";
  resDb.className = "badge";
  resGithub.textContent = "Checking...";
  resGithub.className = "badge";
  resClang.textContent = "Checking...";
  resClang.className = "badge";
  resBlack.textContent = "Checking...";
  resBlack.className = "badge";

  // 1. Health check
  try {
    const healthRes = await fetch(`${url}/api/v1/health`);
    if (!healthRes.ok) {
      throw new Error(`HTTP ${healthRes.status}`);
    }
    const health = await healthRes.json();

    resServer.textContent = "Online";
    resServer.className = "badge success";

    if (health.ok) {
      resDb.textContent = "Connected";
      resDb.className = "badge success";
    } else {
      resDb.textContent = "Error";
      resDb.className = "badge danger";
    }

    resClang.textContent = health.tools?.clangFormat ? "Ready" : "Not Found (Fail-Open)";
    resClang.className = health.tools?.clangFormat ? "badge success" : "badge warning";

    resBlack.textContent = health.tools?.black ? "Ready" : "Not Found (Fail-Open)";
    resBlack.className = health.tools?.black ? "badge success" : "badge warning";
  } catch (err) {
    resServer.textContent = `Offline (${err.message})`;
    resServer.className = "badge danger";
    resDb.textContent = "N/A";
    resDb.className = "badge danger";
    resGithub.textContent = "N/A";
    resGithub.className = "badge danger";
    resClang.textContent = "N/A";
    resClang.className = "badge";
    resBlack.textContent = "N/A";
    resBlack.className = "badge";
    return;
  }

  // 2. Secret and GitHub verify
  try {
    const verifyRes = await fetch(`${url}/api/v1/github/verify`, {
      method: "POST",
      headers: {
        "X-APS-Secret": secret,
      },
    });

    if (verifyRes.status === 401) {
      resGithub.textContent = "Invalid Secret (401)";
      resGithub.className = "badge danger";
      return;
    }

    if (!verifyRes.ok) {
      const errData = await verifyRes.json().catch(() => ({}));
      const msg = errData.error?.message || errData.error?.code || `HTTP ${verifyRes.status}`;
      resGithub.textContent = msg;
      resGithub.title = msg;
      resGithub.className = "badge danger";
      return;
    }

    const data = await verifyRes.json();
    if (data.canPush) {
      resGithub.textContent = `${data.repo} (Push OK)`;
      resGithub.className = "badge success";
    } else {
      resGithub.textContent = `${data.repo} (No Push Permission)`;
      resGithub.className = "badge warning";
    }
  } catch (err) {
    resGithub.textContent = `Error (${err.message})`;
    resGithub.className = "badge danger";
  }
});

document.addEventListener("DOMContentLoaded", loadSettings);

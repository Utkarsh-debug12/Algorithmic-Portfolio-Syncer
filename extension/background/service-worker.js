import { normalizeLeetCodePayload, normalizeCodeforcesPayload } from "../shared/normalize.js";
import { DEFAULT_CONFIG, STORAGE_KEYS, BADGE_COLORS } from "../shared/constants.js";

const recentBurstSubmissions = new Set();

async function getStoredSettings() {
  const result = await chrome.storage.local.get([
    STORAGE_KEYS.SERVER_URL,
    STORAGE_KEYS.SHARED_SECRET,
    STORAGE_KEYS.PAUSED,
    STORAGE_KEYS.LAST_SYNCS,
  ]);

  return {
    serverUrl: result[STORAGE_KEYS.SERVER_URL] || DEFAULT_CONFIG.SERVER_URL,
    sharedSecret: result[STORAGE_KEYS.SHARED_SECRET] || DEFAULT_CONFIG.SHARED_SECRET,
    paused: Boolean(result[STORAGE_KEYS.PAUSED]),
    lastSyncs: Array.isArray(result[STORAGE_KEYS.LAST_SYNCS])
      ? result[STORAGE_KEYS.LAST_SYNCS]
      : [],
  };
}

async function recordSyncEntry(entry) {
  const { lastSyncs } = await getStoredSettings();
  const updated = [
    entry,
    ...lastSyncs.filter((item) => item.submissionId !== entry.submissionId),
  ].slice(0, 20);
  await chrome.storage.local.set({ [STORAGE_KEYS.LAST_SYNCS]: updated });
}

async function flashBadge(text, color) {
  try {
    await chrome.action.setBadgeText({ text });
    await chrome.action.setBadgeBackgroundColor({ color });
    // Clear badge after 6 seconds
    setTimeout(async () => {
      try {
        await chrome.action.setBadgeText({ text: "" });
      } catch {
        // SW may have unloaded
      }
    }, 6000);
  } catch (err) {
    console.warn("[APS] Could not set badge:", err);
  }
}

async function handleSubmission(rawPayload) {
  const platform = rawPayload.platform;
  const subId = String(rawPayload.submissionId);

  // In-memory quick burst dedupe
  if (recentBurstSubmissions.has(subId)) {
    return { status: "ignored_burst" };
  }
  recentBurstSubmissions.add(subId);
  setTimeout(() => recentBurstSubmissions.delete(subId), 10000);

  let canonical;
  if (platform === "leetcode") {
    canonical = normalizeLeetCodePayload(rawPayload);
  } else if (platform === "codeforces") {
    canonical = normalizeCodeforcesPayload(rawPayload);
  } else {
    console.warn("[APS] Unknown platform:", platform);
    return { error: "Unknown platform" };
  }

  const { serverUrl, sharedSecret } = await getStoredSettings();

  try {
    const res = await fetch(`${serverUrl}/api/v1/submissions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-APS-Secret": sharedSecret,
      },
      body: JSON.stringify(canonical),
    });

    const data = await res.json().catch(() => ({}));

    if (res.status === 202) {
      // Queued for sync
      await flashBadge("SYNC", BADGE_COLORS.OK);
      await recordSyncEntry({
        submissionId: data.submissionId,
        jobId: data.jobId,
        platform,
        problemTitle: canonical.problem.title,
        problemSlug: canonical.problem.slug,
        problemKey: canonical.problem.id,
        language: canonical.language,
        status: "queued",
        timestamp: new Date().toISOString(),
      });
      return { success: true, status: "queued", ...data };
    }

    if (res.status === 200 && data.status === "duplicate") {
      // Duplicate
      await flashBadge("DUP", BADGE_COLORS.DUP);
      await recordSyncEntry({
        submissionId: data.existingSubmissionId || subId,
        platform,
        problemTitle: canonical.problem.title,
        problemSlug: canonical.problem.slug,
        problemKey: canonical.problem.id,
        language: canonical.language,
        status: "duplicate",
        timestamp: new Date().toISOString(),
      });
      return { success: true, status: "duplicate", ...data };
    }

    if (res.status === 422 && data.error?.code === "UNSUPPORTED_LANGUAGE") {
      // Muted badge for unsupported language
      await flashBadge("SKIP", BADGE_COLORS.MUTED);
      return { status: "unsupported_language", message: data.error.message };
    }

    // Other error
    await flashBadge("ERR", BADGE_COLORS.ERROR);
    await recordSyncEntry({
      submissionId: subId,
      platform,
      problemTitle: canonical.problem.title,
      problemSlug: canonical.problem.slug,
      language: canonical.language,
      status: "error",
      error: data.error?.message || `HTTP ${res.status}`,
      timestamp: new Date().toISOString(),
    });
    return { error: data.error || `Server responded with ${res.status}` };
  } catch (err) {
    console.error("[APS] Failed to communicate with sync server:", err);
    await flashBadge("ERR", BADGE_COLORS.ERROR);
    await recordSyncEntry({
      submissionId: subId,
      platform,
      problemTitle: canonical.problem.title,
      problemSlug: canonical.problem.slug,
      language: canonical.language,
      status: "server_offline",
      error: err.message,
      timestamp: new Date().toISOString(),
    });
    return { error: err.message };
  }
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type === "APS_SUBMISSION_ACCEPTED" && message.payload) {
    handleSubmission(message.payload).then(sendResponse);
    return true; // Keep channel open for async response
  }

  if (message?.type === "APS_PING") {
    getStoredSettings().then(async ({ serverUrl }) => {
      try {
        const res = await fetch(`${serverUrl}/api/v1/health`);
        const data = await res.json();
        sendResponse({ ok: true, health: data });
      } catch (err) {
        sendResponse({ ok: false, error: err.message });
      }
    });
    return true;
  }
});

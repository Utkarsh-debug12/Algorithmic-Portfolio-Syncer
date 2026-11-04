import { normalizeLeetCodePayload, normalizeCodeforcesPayload } from "../shared/normalize.js";
import { DEFAULT_CONFIG, STORAGE_KEYS, BADGE_COLORS } from "../shared/constants.js";
import { commitDirectFiles, getExistingFileSha } from "../shared/github.js";
import {
  getSolutionPath,
  getReadmePath,
  renderSolutionFile,
  renderProblemReadme,
  renderCommitMessage,
} from "../shared/render.js";

const recentBurstSubmissions = new Set();

async function getStoredSettings() {
  const result = await chrome.storage.local.get([
    STORAGE_KEYS.SERVER_URL,
    STORAGE_KEYS.SHARED_SECRET,
    STORAGE_KEYS.PAUSED,
    STORAGE_KEYS.LAST_SYNCS,
    STORAGE_KEYS.SYNC_MODE,
    STORAGE_KEYS.GITHUB_TOKEN,
    STORAGE_KEYS.GITHUB_OWNER,
    STORAGE_KEYS.GITHUB_REPO,
    STORAGE_KEYS.GITHUB_BRANCH,
    STORAGE_KEYS.UPDATE_EXISTING,
  ]);

  return {
    serverUrl: result[STORAGE_KEYS.SERVER_URL] || DEFAULT_CONFIG.SERVER_URL,
    sharedSecret: result[STORAGE_KEYS.SHARED_SECRET] || DEFAULT_CONFIG.SHARED_SECRET,
    paused: Boolean(result[STORAGE_KEYS.PAUSED]),
    syncMode: result[STORAGE_KEYS.SYNC_MODE] || DEFAULT_CONFIG.SYNC_MODE,
    githubToken: result[STORAGE_KEYS.GITHUB_TOKEN] || "",
    githubOwner: result[STORAGE_KEYS.GITHUB_OWNER] || "",
    githubRepo: result[STORAGE_KEYS.GITHUB_REPO] || "",
    githubBranch: result[STORAGE_KEYS.GITHUB_BRANCH] || DEFAULT_CONFIG.GITHUB_BRANCH,
    updateExisting: Boolean(result[STORAGE_KEYS.UPDATE_EXISTING]),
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
  ].slice(0, 25);
  await chrome.storage.local.set({ [STORAGE_KEYS.LAST_SYNCS]: updated });
}

async function flashBadge(text, color) {
  try {
    await chrome.action.setBadgeText({ text });
    await chrome.action.setBadgeBackgroundColor({ color });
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

async function isServerOnline(serverUrl) {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 1500);
    const res = await fetch(`${serverUrl}/api/v1/health`, {
      signal: controller.signal,
    });
    clearTimeout(timeout);
    if (res.ok) {
      const data = await res.json();
      return Boolean(data.ok);
    }
    return false;
  } catch {
    return false;
  }
}

async function handleDirectSync(canonical, settings, subId) {
  const { githubToken, githubOwner, githubRepo, githubBranch, updateExisting } = settings;

  if (!githubToken || !githubOwner || !githubRepo) {
    await flashBadge("CFG", BADGE_COLORS.MUTED);
    await recordSyncEntry({
      submissionId: subId,
      platform: canonical.platform,
      problemTitle: canonical.problem.title,
      problemSlug: canonical.problem.slug,
      problemKey: canonical.problem.id,
      language: canonical.language,
      status: "error",
      error: "Setup required: Please configure GitHub token & repository in extension settings.",
      mode: "direct",
      timestamp: new Date().toISOString(),
    });
    return {
      error: "Setup required: Please configure GitHub token & repository in extension settings.",
    };
  }

  const solutionPath = getSolutionPath(
    canonical.platform,
    canonical.problem.id,
    canonical.problem.slug,
    canonical.language
  );
  const readmePath = getReadmePath(
    canonical.platform,
    canonical.problem.id,
    canonical.problem.slug
  );

  // Check if file already exists in repository
  const existingSha = await getExistingFileSha({
    token: githubToken,
    owner: githubOwner,
    repo: githubRepo,
    branch: githubBranch,
    path: solutionPath,
  });

  if (existingSha && !updateExisting) {
    await flashBadge("DUP", BADGE_COLORS.DUP);
    await recordSyncEntry({
      submissionId: subId,
      platform: canonical.platform,
      problemTitle: canonical.problem.title,
      problemSlug: canonical.problem.slug,
      problemKey: canonical.problem.id,
      language: canonical.language,
      status: "duplicate",
      mode: "direct",
      timestamp: new Date().toISOString(),
    });
    return { success: true, status: "duplicate", message: "File already exists in repository." };
  }

  const solutionContent = renderSolutionFile({
    platform: canonical.platform,
    problemKey: canonical.problem.id,
    title: canonical.problem.title,
    difficulty: canonical.problem.difficulty,
    url: canonical.problem.url,
    language: canonical.language,
    runtimeMs: canonical.result.runtimeMs,
    memoryMb: canonical.result.memoryMb,
    runtimePercentile: canonical.result.runtimePercentile,
    memoryPercentile: canonical.result.memoryPercentile,
    code: canonical.code,
  });

  const readmeContent = renderProblemReadme({
    platform: canonical.platform,
    problemKey: canonical.problem.id,
    title: canonical.problem.title,
    difficulty: canonical.problem.difficulty,
    url: canonical.problem.url,
    language: canonical.language,
    runtimeMs: canonical.result.runtimeMs,
    memoryMb: canonical.result.memoryMb,
    runtimePercentile: canonical.result.runtimePercentile,
    memoryPercentile: canonical.result.memoryPercentile,
    submittedAt: canonical.submittedAt,
  });

  const commitMessage = renderCommitMessage({
    platform: canonical.platform,
    problemKey: canonical.problem.id,
    slug: canonical.problem.slug,
    language: canonical.language,
  });

  try {
    const commitResult = await commitDirectFiles({
      token: githubToken,
      owner: githubOwner,
      repo: githubRepo,
      branch: githubBranch,
      files: [
        { path: solutionPath, content: solutionContent },
        { path: readmePath, content: readmeContent },
      ],
      message: commitMessage,
    });

    await flashBadge("SYNC", BADGE_COLORS.OK);
    await recordSyncEntry({
      submissionId: subId,
      platform: canonical.platform,
      problemTitle: canonical.problem.title,
      problemSlug: canonical.problem.slug,
      problemKey: canonical.problem.id,
      language: canonical.language,
      status: "synced",
      mode: "direct",
      commitSha: commitResult.commitSha,
      commit_url: commitResult.commitUrl,
      timestamp: new Date().toISOString(),
    });

    return { success: true, status: "synced", ...commitResult };
  } catch (err) {
    console.error("[APS Direct Sync Error]:", err);
    await flashBadge("ERR", BADGE_COLORS.ERROR);
    await recordSyncEntry({
      submissionId: subId,
      platform: canonical.platform,
      problemTitle: canonical.problem.title,
      problemSlug: canonical.problem.slug,
      problemKey: canonical.problem.id,
      language: canonical.language,
      status: "failed",
      error: err.message,
      mode: "direct",
      timestamp: new Date().toISOString(),
    });
    return { error: err.message };
  }
}

async function handleSubmission(rawPayload) {
  const platform = rawPayload.platform;
  const subId = String(rawPayload.submissionId);

  // In-memory burst dedupe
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

  const settings = await getStoredSettings();

  if (settings.paused) {
    await flashBadge("PAUS", BADGE_COLORS.MUTED);
    return { status: "paused" };
  }

  // Determine whether to use Local Companion or Direct GitHub Sync
  const useLocal =
    settings.syncMode === "local" ||
    (settings.syncMode === "auto" && (await isServerOnline(settings.serverUrl)));

  if (useLocal) {
    try {
      const res = await fetch(`${settings.serverUrl}/api/v1/submissions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-APS-Secret": settings.sharedSecret,
        },
        body: JSON.stringify(canonical),
      });

      const data = await res.json().catch(() => ({}));

      if (res.status === 202) {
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
          mode: "local",
          timestamp: new Date().toISOString(),
        });
        return { success: true, status: "queued", ...data };
      }

      if (res.status === 200 && data.status === "duplicate") {
        await flashBadge("DUP", BADGE_COLORS.DUP);
        await recordSyncEntry({
          submissionId: data.existingSubmissionId || subId,
          platform,
          problemTitle: canonical.problem.title,
          problemSlug: canonical.problem.slug,
          problemKey: canonical.problem.id,
          language: canonical.language,
          status: "duplicate",
          mode: "local",
          timestamp: new Date().toISOString(),
        });
        return { success: true, status: "duplicate", ...data };
      }

      if (res.status === 422 && data.error?.code === "UNSUPPORTED_LANGUAGE") {
        await flashBadge("SKIP", BADGE_COLORS.MUTED);
        return { status: "unsupported_language", message: data.error.message };
      }

      // Other error from server
      await flashBadge("ERR", BADGE_COLORS.ERROR);
      await recordSyncEntry({
        submissionId: subId,
        platform,
        problemTitle: canonical.problem.title,
        problemSlug: canonical.problem.slug,
        language: canonical.language,
        status: "error",
        error: data.error?.message || `HTTP ${res.status}`,
        mode: "local",
        timestamp: new Date().toISOString(),
      });
      return { error: data.error || `Server responded with ${res.status}` };
    } catch (err) {
      // If auto mode and local server failed, try direct fallback
      if (settings.syncMode === "auto" && settings.githubToken) {
        return handleDirectSync(canonical, settings, subId);
      }

      await flashBadge("ERR", BADGE_COLORS.ERROR);
      await recordSyncEntry({
        submissionId: subId,
        platform,
        problemTitle: canonical.problem.title,
        problemSlug: canonical.problem.slug,
        language: canonical.language,
        status: "server_offline",
        error: err.message,
        mode: "local",
        timestamp: new Date().toISOString(),
      });
      return { error: err.message };
    }
  }

  // Direct In-Browser GitHub Sync Mode
  return handleDirectSync(canonical, settings, subId);
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type === "APS_SUBMISSION_ACCEPTED" && message.payload) {
    handleSubmission(message.payload).then(sendResponse);
    return true;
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

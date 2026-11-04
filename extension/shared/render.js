export function getFileExtension(language) {
  const normalized = (language || "").toLowerCase().trim();
  switch (normalized) {
    case "cpp":
      return "cpp";
    case "python":
      return "py";
    default:
      return "txt";
  }
}

export function formatProblemFolder(platform, problemKey, slug) {
  const cleanSlug = (slug || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-_]/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");

  if (platform === "leetcode") {
    const num = parseInt(problemKey, 10);
    const key = !isNaN(num) ? String(num).padStart(4, "0") : problemKey;
    return `${key}-${cleanSlug}`;
  }

  return `${problemKey}-${cleanSlug}`;
}

export function getSolutionPath(platform, problemKey, slug, language) {
  const folder = formatProblemFolder(platform, problemKey, slug);
  const ext = getFileExtension(language);
  return `${platform}/${folder}/solution.${ext}`;
}

export function getReadmePath(platform, problemKey, slug) {
  const folder = formatProblemFolder(platform, problemKey, slug);
  return `${platform}/${folder}/README.md`;
}

function getPlatformDisplayName(platform) {
  if (platform === "leetcode") return "LeetCode";
  if (platform === "codeforces") return "Codeforces";
  return platform;
}

function getLanguageDisplayName(lang) {
  const normalized = (lang || "").toLowerCase().trim();
  if (normalized === "cpp") return "C++";
  if (normalized === "python") return "Python";
  return lang;
}

function formatStats(runtimeMs, memoryMb, runtimePercentile, memoryPercentile) {
  const parts = [];
  if (runtimeMs != null) {
    let rt = `${runtimeMs} ms`;
    if (runtimePercentile != null) {
      rt += ` (beats ${runtimePercentile}%)`;
    }
    parts.push(`Runtime: ${rt}`);
  }
  if (memoryMb != null) {
    let mem = `${memoryMb} MB`;
    if (memoryPercentile != null) {
      mem += ` (beats ${memoryPercentile}%)`;
    }
    parts.push(`Memory: ${mem}`);
  }
  return parts.join("  ");
}

export function renderSolutionFile({
  platform,
  problemKey,
  title,
  difficulty,
  url,
  language,
  runtimeMs,
  memoryMb,
  runtimePercentile,
  memoryPercentile,
  code,
}) {
  const commentPrefix = (language || "").toLowerCase().trim() === "python" ? "#" : "//";
  const platformName = getPlatformDisplayName(platform);
  const langName = getLanguageDisplayName(language);
  const diffStr = difficulty ? ` (${difficulty})` : "";
  const problemStr = `${problemKey}. ${title}${diffStr}`;

  const headerLines = [
    `${commentPrefix} Platform:    ${platformName}`,
    `${commentPrefix} Problem:     ${problemStr}`,
    `${commentPrefix} URL:         ${url}`,
    `${commentPrefix} Language:    ${langName}`,
  ];

  const stats = formatStats(runtimeMs, memoryMb, runtimePercentile, memoryPercentile);
  if (stats) {
    headerLines.push(`${commentPrefix} ${stats}`);
  }

  headerLines.push(`${commentPrefix} Synced by:   Algorithmic Portfolio Syncer (Direct Mode)`);

  return `${headerLines.join("\n")}\n\n${code.trim()}\n`;
}

export function renderProblemReadme({
  platform,
  problemKey,
  title,
  difficulty,
  url,
  language,
  runtimeMs,
  memoryMb,
  runtimePercentile,
  memoryPercentile,
  submittedAt,
}) {
  const platformName = getPlatformDisplayName(platform);
  const langName = getLanguageDisplayName(language);
  const diffStr = difficulty || "N/A";

  const rtStr =
    runtimeMs != null
      ? `${runtimeMs} ms${runtimePercentile != null ? ` (beats ${runtimePercentile}%)` : ""}`
      : "N/A";
  const memStr =
    memoryMb != null
      ? `${memoryMb} MB${memoryPercentile != null ? ` (beats ${memoryPercentile}%)` : ""}`
      : "N/A";
  const dateStr = submittedAt || new Date().toISOString();

  return `# ${problemKey}. ${title}

- **Platform:** ${platformName}
- **Difficulty:** ${diffStr}
- **URL:** [${url}](${url})

## Submissions

| Language | Runtime | Memory | Submitted |
|---|---|---|---|
| ${langName} | ${rtStr} | ${memStr} | ${dateStr} |
`;
}

export function renderCommitMessage({ platform, problemKey, slug, language }) {
  const folder = formatProblemFolder(platform, problemKey, slug);
  const folderParts = folder.split("-");
  const key = folderParts[0];
  const slugRest = folderParts.slice(1).join("-");
  const targetSlug = slugRest || slug;
  const langCode = (language || "").toLowerCase().trim();

  return `feat(${platform}): add ${key} ${targetSlug} (${langCode})`;
}

import { formatProblemFolder } from "./utils/paths.js";

function getLanguageDisplayName(lang) {
  const normalized = (lang || "").toLowerCase().trim();
  if (normalized === "cpp") return "C++";
  if (normalized === "python") return "Python";
  return lang;
}

function getPlatformDisplayName(platform) {
  if (platform === "leetcode") return "LeetCode";
  if (platform === "codeforces") return "Codeforces";
  return platform;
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
  analysis,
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

  if (analysis?.timeComplexity && analysis?.spaceComplexity) {
    headerLines.push(
      `${commentPrefix} Complexity:  Time ${analysis.timeComplexity}  |  Space ${analysis.spaceComplexity}   [LLM-estimated]`
    );
  }

  headerLines.push(`${commentPrefix} Synced by:   Algorithmic Portfolio Syncer`);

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
  analysis,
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

  let complexitySection = "";
  if (analysis?.timeComplexity && analysis?.spaceComplexity) {
    const explanationLine = analysis.explanation
      ? `> **Explanation:** ${analysis.explanation}\n>\n`
      : "";
    complexitySection = `
## Complexity

| Metric | Complexity |
|---|---|
| Time | ${analysis.timeComplexity} |
| Space | ${analysis.spaceComplexity} |

${explanationLine}> *Complexity annotations are LLM-generated and may be inaccurate.*
`;
  }

  return `# ${problemKey}. ${title}

- **Platform:** ${platformName}
- **Difficulty:** ${diffStr}
- **URL:** [${url}](${url})
${complexitySection}
## Submissions

| Language | Runtime | Memory | Submitted |
|---|---|---|---|
| ${langName} | ${rtStr} | ${memStr} | ${dateStr} |
`;
}

export function renderCommitMessage({ platform, problemKey, slug, language, isUpdate = false }) {
  const folder = formatProblemFolder(platform, problemKey, slug);
  const folderParts = folder.split("-");
  const key = folderParts[0];
  const slugRest = folderParts.slice(1).join("-");
  const targetSlug = slugRest || slug;
  const langCode = (language || "").toLowerCase().trim();

  if (isUpdate) {
    return `fix(${platform}): update ${key} ${targetSlug} (${langCode}) with faster solution`;
  }
  return `feat(${platform}): add ${key} ${targetSlug} (${langCode})`;
}

export function renderRootIndexReadme(problems = []) {
  let lcEasy = 0;
  let lcMed = 0;
  let lcHard = 0;
  let lcTotal = 0;
  let cfTotal = 0;

  for (const p of problems) {
    if (p.platform === "leetcode") {
      lcTotal++;
      const diff = (p.difficulty || "").toLowerCase();
      if (diff === "easy") lcEasy++;
      else if (diff === "medium") lcMed++;
      else if (diff === "hard") lcHard++;
    } else if (p.platform === "codeforces") {
      cfTotal++;
    }
  }

  const totalSolved = problems.length;

  const rows = problems.map((p) => {
    const folder = formatProblemFolder(p.platform, p.problem_key, p.slug);
    const link = `${p.platform}/${folder}/README.md`;
    const platformDisplay = getPlatformDisplayName(p.platform);
    const diff = p.difficulty || "N/A";
    const langs = p.languages || "N/A";
    const solvedDate = p.last_solved_at ? p.last_solved_at.slice(0, 10) : "N/A";

    return `| ${p.problem_key} | [${p.title}](${link}) | ${platformDisplay} | ${diff} | ${langs} | ${solvedDate} |`;
  });

  const catalogTable =
    rows.length > 0
      ? `| # | Problem | Platform | Difficulty | Language(s) | Solved Date |
|---|---|---|---|---|---|
${rows.join("\n")}`
      : "_No problems synchronized yet._";

  return `# 🚀 Algorithmic Portfolio

Automated competitive programming & algorithmic problem portfolio, synced by [Algorithmic Portfolio Syncer](https://github.com/utkarshkumar/Algorithmic-Portfolio-Syncer).

## 📊 Solved Statistics

| Metric | Count |
|---|---|
| **Total Solved** | **${totalSolved}** |
| **LeetCode** | **${lcTotal}** |
| ├─ Easy | ${lcEasy} |
| ├─ Medium | ${lcMed} |
| └─ Hard | ${lcHard} |
| **Codeforces** | **${cfTotal}** |

## 📁 Problems Catalog

${catalogTable}
`;
}

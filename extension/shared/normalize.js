export function normalizeLanguage(rawLang) {
  if (!rawLang || typeof rawLang !== "string") return "";
  const lower = rawLang.toLowerCase().trim();

  if (lower === "cpp" || lower === "c++" || lower.includes("c++") || lower.includes("clang++")) {
    return "cpp";
  }

  if (
    lower === "python" ||
    lower === "python3" ||
    lower.includes("python") ||
    lower.includes("pypy")
  ) {
    return "python";
  }

  return lower;
}

export function parseRuntimeMs(val) {
  if (typeof val === "number" && !isNaN(val)) return Math.round(val);
  if (typeof val === "string") {
    const num = parseFloat(val.replace(/[^\d.]/g, ""));
    return isNaN(num) ? null : Math.round(num);
  }
  return null;
}

export function parseMemoryMb(val) {
  if (typeof val === "number" && !isNaN(val)) return Number(val.toFixed(1));
  if (typeof val === "string") {
    const num = parseFloat(val.replace(/[^\d.]/g, ""));
    return isNaN(num) ? null : Number(num.toFixed(1));
  }
  return null;
}

export function isLeetCodeAccepted(checkResult) {
  if (!checkResult) return false;
  return checkResult.state === "SUCCESS" && checkResult.status_msg === "Accepted";
}

export function isCodeforcesAccepted(verdict) {
  if (!verdict || typeof verdict !== "string") return false;
  const clean = verdict.trim().toUpperCase();
  return clean === "ACCEPTED" || clean === "OK";
}

export function normalizeLeetCodePayload({
  submissionId,
  questionId,
  slug,
  title,
  difficulty,
  tags = [],
  lang,
  code,
  checkResult = {},
  submittedAt,
  clientVersion = "0.1.0",
  userAgent = "Chrome/120",
}) {
  const normLang = normalizeLanguage(lang);
  const runtimeMs = parseRuntimeMs(checkResult.status_runtime || checkResult.runtime);
  const memoryMb = parseMemoryMb(checkResult.status_memory || checkResult.memory);

  const runtimePercentile =
    checkResult.runtime_percentile != null
      ? Number(Number(checkResult.runtime_percentile).toFixed(1))
      : null;
  const memoryPercentile =
    checkResult.memory_percentile != null
      ? Number(Number(checkResult.memory_percentile).toFixed(1))
      : null;

  return {
    platform: "leetcode",
    platformSubmissionId: String(submissionId),
    problem: {
      id: String(questionId || slug),
      slug: String(slug).toLowerCase().trim(),
      title: title || slug,
      difficulty: difficulty || null,
      url: `https://leetcode.com/problems/${slug}/`,
      tags: Array.isArray(tags) ? tags : [],
    },
    language: normLang,
    code: String(code || ""),
    result: {
      status: "Accepted",
      runtimeMs,
      memoryMb,
      runtimePercentile,
      memoryPercentile,
    },
    submittedAt: submittedAt || new Date().toISOString(),
    client: {
      extensionVersion: clientVersion,
      userAgent: userAgent || "Chrome",
    },
  };
}

export function normalizeCodeforcesPayload({
  submissionId,
  contestId,
  problemIndex,
  slug,
  title,
  difficulty,
  tags = [],
  lang,
  code,
  timeConsumedMillis,
  memoryConsumedBytes,
  submittedAt,
  clientVersion = "0.1.0",
  userAgent = "Chrome/120",
}) {
  const normLang = normalizeLanguage(lang);
  const problemKey = `${contestId}${problemIndex}`;
  const problemSlug =
    slug ||
    title
      ?.toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") ||
    problemKey;

  const runtimeMs = timeConsumedMillis != null ? Math.round(Number(timeConsumedMillis)) : null;
  const memoryMb =
    memoryConsumedBytes != null
      ? Number((Number(memoryConsumedBytes) / (1024 * 1024)).toFixed(1))
      : null;

  return {
    platform: "codeforces",
    platformSubmissionId: String(submissionId),
    problem: {
      id: problemKey,
      slug: problemSlug,
      title: title || `${contestId}${problemIndex}`,
      difficulty: difficulty ? String(difficulty) : null,
      url: `https://codeforces.com/problemset/problem/${contestId}/${problemIndex}`,
      tags: Array.isArray(tags) ? tags : [],
    },
    language: normLang,
    code: String(code || ""),
    result: {
      status: "Accepted",
      runtimeMs,
      memoryMb,
      runtimePercentile: null,
      memoryPercentile: null,
    },
    submittedAt: submittedAt || new Date().toISOString(),
    client: {
      extensionVersion: clientVersion,
      userAgent: userAgent || "Chrome",
    },
  };
}

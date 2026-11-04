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
    // If numeric, pad to 4 digits (e.g. "1" -> "0001")
    const num = parseInt(problemKey, 10);
    const key = !isNaN(num) ? String(num).padStart(4, "0") : problemKey;
    return `${key}-${cleanSlug}`;
  }

  // Codeforces (e.g. 1352C-k-th-not-divisible-by-n)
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

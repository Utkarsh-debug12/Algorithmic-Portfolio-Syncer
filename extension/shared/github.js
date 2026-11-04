const GITHUB_API_BASE = "https://api.github.com";

function getHeaders(token) {
  return {
    Authorization: `Bearer ${token}`,
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "Content-Type": "application/json",
  };
}

export async function verifyDirectGithubAccess({ token, owner, repo }) {
  if (!token || !owner || !repo) {
    throw new Error("Missing GitHub token, owner, or repo");
  }

  const res = await fetch(`${GITHUB_API_BASE}/repos/${owner}/${repo}`, {
    headers: getHeaders(token),
  });

  if (res.status === 401) {
    throw new Error("GitHub authentication failed - check token");
  }
  if (res.status === 403) {
    throw new Error(`Access forbidden for ${owner}/${repo}. Check token permissions.`);
  }
  if (res.status === 404) {
    throw new Error(`Repository ${owner}/${repo} not found on GitHub.`);
  }
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || `GitHub error (HTTP ${res.status})`);
  }

  const data = await res.json();
  const canPush = Boolean(data.permissions?.push || data.permissions?.admin);

  return {
    login: owner,
    repo: data.full_name,
    canPush,
  };
}

export async function getExistingFileSha({ token, owner, repo, branch = "main", path: filePath }) {
  try {
    const res = await fetch(
      `${GITHUB_API_BASE}/repos/${owner}/${repo}/contents/${filePath}?ref=${branch}`,
      { headers: getHeaders(token) }
    );
    if (res.ok) {
      const data = await res.json();
      return data.sha || null;
    }
    return null;
  } catch {
    return null;
  }
}

export async function commitDirectFiles({ token, owner, repo, branch = "main", files, message }) {
  const headers = getHeaders(token);

  // 1. Get current branch ref
  const refRes = await fetch(`${GITHUB_API_BASE}/repos/${owner}/${repo}/git/ref/heads/${branch}`, {
    headers,
  });

  if (!refRes.ok) {
    const err = await refRes.json().catch(() => ({}));
    throw new Error(err.message || `Could not find branch '${branch}' (HTTP ${refRes.status})`);
  }
  const refData = await refRes.json();
  const latestCommitSha = refData.object.sha;

  // 2. Get base tree SHA from latest commit
  const commitRes = await fetch(
    `${GITHUB_API_BASE}/repos/${owner}/${repo}/git/commits/${latestCommitSha}`,
    { headers }
  );
  if (!commitRes.ok) {
    throw new Error(`Failed to read commit ${latestCommitSha}`);
  }
  const commitData = await commitRes.json();
  const baseTreeSha = commitData.tree.sha;

  // 3. Create tree items
  const tree = files.map((file) => ({
    path: file.path,
    mode: "100644",
    type: "blob",
    content: file.content,
  }));

  const treeRes = await fetch(`${GITHUB_API_BASE}/repos/${owner}/${repo}/git/trees`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      base_tree: baseTreeSha,
      tree,
    }),
  });

  if (!treeRes.ok) {
    const err = await treeRes.json().catch(() => ({}));
    throw new Error(err.message || `Failed to create Git tree (HTTP ${treeRes.status})`);
  }
  const treeData = await treeRes.json();

  // 4. Create new commit
  const newCommitRes = await fetch(`${GITHUB_API_BASE}/repos/${owner}/${repo}/git/commits`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      message,
      tree: treeData.sha,
      parents: [latestCommitSha],
    }),
  });

  if (!newCommitRes.ok) {
    const err = await newCommitRes.json().catch(() => ({}));
    throw new Error(err.message || `Failed to create commit (HTTP ${newCommitRes.status})`);
  }
  const newCommitData = await newCommitRes.json();

  // 5. Update branch ref
  const updateRefRes = await fetch(
    `${GITHUB_API_BASE}/repos/${owner}/${repo}/git/refs/heads/${branch}`,
    {
      method: "PATCH",
      headers,
      body: JSON.stringify({
        sha: newCommitData.sha,
        force: false,
      }),
    }
  );

  if (!updateRefRes.ok) {
    const err = await updateRefRes.json().catch(() => ({}));
    throw new Error(err.message || `Failed to update branch ref (HTTP ${updateRefRes.status})`);
  }

  return {
    commitSha: newCommitData.sha,
    commitUrl: `https://github.com/${owner}/${repo}/commit/${newCommitData.sha}`,
  };
}

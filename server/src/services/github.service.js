import { Octokit } from "@octokit/rest";
import { config } from "../config.js";
import { AppError } from "../utils/errors.js";
import { logger } from "../logger.js";

let defaultOctokit = null;

function getOctokit() {
  if (!defaultOctokit && config.GITHUB_TOKEN) {
    defaultOctokit = new Octokit({
      auth: config.GITHUB_TOKEN,
      headers: {
        "X-GitHub-Api-Version": "2022-11-28",
      },
    });
  }
  return defaultOctokit;
}

export async function verifyAccess(octokit = getOctokit()) {
  if (!octokit) {
    throw new AppError("GITHUB_AUTH", 401, "GITHUB_TOKEN is not configured");
  }

  try {
    let login = config.GITHUB_OWNER;
    try {
      const userRes = await octokit.rest.users.getAuthenticated();
      if (userRes?.data?.login) {
        login = userRes.data.login;
      }
    } catch (err) {
      if (err.status === 401) {
        throw err;
      }
      // Fine-grained PATs scoped to repositories return 403 on GET /user; fallback to owner
    }

    const repoRes = await octokit.rest.repos.get({
      owner: config.GITHUB_OWNER,
      repo: config.GITHUB_REPO,
    });

    const permissions = repoRes.data.permissions || {};
    const canPush = Boolean(permissions.push || permissions.admin);

    return {
      login,
      repo: repoRes.data.full_name,
      canPush,
    };
  } catch (err) {
    if (err.status === 401) {
      throw new AppError("GITHUB_AUTH", 401, "GitHub authentication failed - check GITHUB_TOKEN");
    }
    if (err.status === 403) {
      throw new AppError(
        "GITHUB_FORBIDDEN",
        403,
        `Access forbidden for repository ${config.GITHUB_OWNER}/${config.GITHUB_REPO}. Verify token has "Contents: Read and write" permission for this repo.`
      );
    }
    if (err.status === 404) {
      throw new AppError(
        "GITHUB_REPO_NOT_FOUND",
        404,
        `Repository ${config.GITHUB_OWNER}/${config.GITHUB_REPO} not found`
      );
    }
    throw new AppError("GITHUB_ERROR", err.status || 500, err.message);
  }
}

export async function upsertFile(
  {
    path: filePath,
    content,
    message,
    branch = config.GITHUB_BRANCH,
    allowUpdate = config.SYNC_UPDATE_EXISTING,
  },
  octokit = getOctokit()
) {
  if (config.SYNC_DRY_RUN) {
    logger.info(
      { path: filePath, branch, dryRun: true },
      "DRY RUN: Skipping GitHub write operation"
    );
    return {
      commitSha: "dry-run-sha",
      commitUrl: `https://github.com/${config.GITHUB_OWNER}/${config.GITHUB_REPO}/commit/dry-run`,
      updated: false,
    };
  }

  if (!octokit) {
    throw new AppError("GITHUB_AUTH", 401, "GITHUB_TOKEN is not configured");
  }

  let existingSha;
  let isUpdate = false;

  try {
    const existingFile = await octokit.rest.repos.getContent({
      owner: config.GITHUB_OWNER,
      repo: config.GITHUB_REPO,
      path: filePath,
      ref: branch,
    });

    if (existingFile?.data?.sha) {
      existingSha = existingFile.data.sha;
      isUpdate = true;
    }
  } catch (err) {
    if (err.status !== 404) {
      if (err.status === 401) {
        throw new AppError("GITHUB_AUTH", 401, "GitHub authentication failed");
      }
      if (err.status === 403) {
        const error = new AppError(
          "GITHUB_FORBIDDEN",
          403,
          err.message || "GitHub access forbidden"
        );
        if (err.response?.headers?.["retry-after"]) {
          error.retryAfter = parseInt(err.response.headers["retry-after"], 10);
        }
        throw error;
      }
      throw new AppError("GITHUB_ERROR", err.status || 500, err.message);
    }
    // 404 means file doesn't exist yet, which is expected for new additions
  }

  if (isUpdate && !allowUpdate) {
    logger.info(
      { path: filePath, branch },
      "File already exists and update is not allowed - skipping update"
    );
    return {
      skipped: true,
      commitSha: null,
      commitUrl: null,
      updated: false,
    };
  }

  const commitMessage = typeof message === "function" ? message(isUpdate) : message;

  try {
    const base64Content = Buffer.from(content, "utf-8").toString("base64");
    const committer = {
      name: config.GITHUB_COMMIT_AUTHOR_NAME,
      email: config.GITHUB_COMMIT_AUTHOR_EMAIL,
    };

    const res = await octokit.rest.repos.createOrUpdateFileContents({
      owner: config.GITHUB_OWNER,
      repo: config.GITHUB_REPO,
      path: filePath,
      message: commitMessage,
      content: base64Content,
      sha: existingSha,
      branch,
      committer,
      author: committer,
    });

    return {
      commitSha: res.data.commit.sha,
      commitUrl: res.data.commit.html_url,
      updated: isUpdate,
    };
  } catch (err) {
    if (err.status === 401) {
      throw new AppError("GITHUB_AUTH", 401, "GitHub authentication failed");
    }
    if (err.status === 403) {
      const errorMsg = err.message?.includes("Resource not accessible")
        ? "Token lacks Write permission for Contents. In GitHub PAT settings -> Repository permissions -> set 'Contents' to 'Read and write'."
        : err.message || "GitHub access forbidden";
      const error = new AppError("GITHUB_FORBIDDEN", 403, errorMsg);
      if (err.response?.headers?.["retry-after"]) {
        error.retryAfter = parseInt(err.response.headers["retry-after"], 10);
      }
      throw error;
    }
    if (err.status === 404) {
      throw new AppError(
        "GITHUB_REPO_NOT_FOUND",
        404,
        `Repository ${config.GITHUB_OWNER}/${config.GITHUB_REPO} not found`
      );
    }
    throw new AppError("GITHUB_ERROR", err.status || 500, err.message);
  }
}

export async function commitFiles(
  {
    files, // array of { path, content }
    message,
    branch = config.GITHUB_BRANCH,
  },
  octokit = getOctokit()
) {
  if (config.SYNC_DRY_RUN) {
    logger.info(
      { filesCount: files?.length, branch, dryRun: true },
      "DRY RUN: Skipping GitHub atomic commitFiles operation"
    );
    return {
      commitSha: "dry-run-sha",
      commitUrl: `https://github.com/${config.GITHUB_OWNER}/${config.GITHUB_REPO}/commit/dry-run`,
    };
  }

  if (!octokit) {
    throw new AppError("GITHUB_AUTH", 401, "GITHUB_TOKEN is not configured");
  }

  try {
    // 1. Get the branch ref to get latest commit SHA
    const branchRef = await octokit.rest.git.getRef({
      owner: config.GITHUB_OWNER,
      repo: config.GITHUB_REPO,
      ref: `heads/${branch}`,
    });
    const latestCommitSha = branchRef.data.object.sha;

    // 2. Get latest commit to get tree SHA
    const latestCommit = await octokit.rest.git.getCommit({
      owner: config.GITHUB_OWNER,
      repo: config.GITHUB_REPO,
      commit_sha: latestCommitSha,
    });
    const baseTreeSha = latestCommit.data.tree.sha;

    // 3. Build tree items
    const tree = files.map((file) => ({
      path: file.path,
      mode: "100644",
      type: "blob",
      content: file.content,
    }));

    // 4. Create new tree
    const newTree = await octokit.rest.git.createTree({
      owner: config.GITHUB_OWNER,
      repo: config.GITHUB_REPO,
      base_tree: baseTreeSha,
      tree,
    });

    // 5. Create new commit
    const committer = {
      name: config.GITHUB_COMMIT_AUTHOR_NAME,
      email: config.GITHUB_COMMIT_AUTHOR_EMAIL,
    };

    const newCommit = await octokit.rest.git.createCommit({
      owner: config.GITHUB_OWNER,
      repo: config.GITHUB_REPO,
      message,
      tree: newTree.data.sha,
      parents: [latestCommitSha],
      author: committer,
      committer,
    });

    // 6. Update branch ref
    await octokit.rest.git.updateRef({
      owner: config.GITHUB_OWNER,
      repo: config.GITHUB_REPO,
      ref: `heads/${branch}`,
      sha: newCommit.data.sha,
      force: false,
    });

    return {
      commitSha: newCommit.data.sha,
      commitUrl: `https://github.com/${config.GITHUB_OWNER}/${config.GITHUB_REPO}/commit/${newCommit.data.sha}`,
    };
  } catch (err) {
    if (err.status === 401) {
      throw new AppError("GITHUB_AUTH", 401, "GitHub authentication failed");
    }
    if (err.status === 403) {
      const errorMsg = err.message?.includes("Resource not accessible")
        ? "Token lacks Write permission for Contents. In GitHub PAT settings -> Repository permissions -> set 'Contents' to 'Read and write'."
        : err.message || "GitHub access forbidden";
      const error = new AppError("GITHUB_FORBIDDEN", 403, errorMsg);
      if (err.response?.headers?.["retry-after"]) {
        error.retryAfter = parseInt(err.response.headers["retry-after"], 10);
      }
      throw error;
    }
    if (err.status === 404) {
      throw new AppError(
        "GITHUB_REPO_NOT_FOUND",
        404,
        `Repository or branch ${config.GITHUB_OWNER}/${config.GITHUB_REPO}:${branch} not found`
      );
    }
    throw new AppError("GITHUB_ERROR", err.status || 500, err.message);
  }
}

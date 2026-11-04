import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { verifyAccess, upsertFile, commitFiles } from "../../src/services/github.service.js";

describe("GitHub Service", () => {
  describe("verifyAccess", () => {
    test("returns login, repo full name, and canPush when authorized", async () => {
      const mockOctokit = {
        rest: {
          users: {
            getAuthenticated: async () => ({
              data: { login: "octocat" },
            }),
          },
          repos: {
            get: async () => ({
              data: {
                full_name: "octocat/cp-portfolio",
                permissions: { push: true, admin: false },
              },
            }),
          },
        },
      };

      const result = await verifyAccess(mockOctokit);
      assert.deepEqual(result, {
        login: "octocat",
        repo: "octocat/cp-portfolio",
        canPush: true,
      });
    });

    test("throws AppError 401 GITHUB_AUTH when credentials are invalid", async () => {
      const mockOctokit = {
        rest: {
          users: {
            getAuthenticated: async () => {
              const err = new Error("Bad credentials");
              err.status = 401;
              throw err;
            },
          },
        },
      };

      await assert.rejects(
        async () => {
          await verifyAccess(mockOctokit);
        },
        (err) => {
          assert.equal(err.code, "GITHUB_AUTH");
          assert.equal(err.httpStatus, 401);
          return true;
        }
      );
    });

    test("throws AppError 404 GITHUB_REPO_NOT_FOUND when repo does not exist", async () => {
      const mockOctokit = {
        rest: {
          users: {
            getAuthenticated: async () => ({
              data: { login: "octocat" },
            }),
          },
          repos: {
            get: async () => {
              const err = new Error("Not Found");
              err.status = 404;
              throw err;
            },
          },
        },
      };

      await assert.rejects(
        async () => {
          await verifyAccess(mockOctokit);
        },
        (err) => {
          assert.equal(err.code, "GITHUB_REPO_NOT_FOUND");
          assert.equal(err.httpStatus, 404);
          return true;
        }
      );
    });
  });

  describe("upsertFile", () => {
    test("creates new file when file does not exist", async () => {
      let createdPayload = null;

      const mockOctokit = {
        rest: {
          repos: {
            getContent: async () => {
              const err = new Error("Not Found");
              err.status = 404;
              throw err;
            },
            createOrUpdateFileContents: async (payload) => {
              createdPayload = payload;
              return {
                data: {
                  commit: {
                    sha: "new-commit-sha-123",
                    html_url: "https://github.com/octocat/cp-portfolio/commit/new-commit-sha-123",
                  },
                },
              };
            },
          },
        },
      };

      const result = await upsertFile(
        {
          path: "leetcode/0001-two-sum/solution.cpp",
          content: "// my code",
          message: (isUpdate) => (isUpdate ? "fix" : "feat: add 0001 two-sum"),
          allowUpdate: true,
        },
        mockOctokit
      );

      assert.equal(result.commitSha, "new-commit-sha-123");
      assert.equal(result.updated, false);
      assert.equal(createdPayload.path, "leetcode/0001-two-sum/solution.cpp");
      assert.equal(createdPayload.message, "feat: add 0001 two-sum");
      assert.equal(createdPayload.sha, undefined);
      assert.equal(Buffer.from(createdPayload.content, "base64").toString("utf-8"), "// my code");
    });

    test("updates existing file when file already exists and allowUpdate is true", async () => {
      let updatedPayload = null;

      const mockOctokit = {
        rest: {
          repos: {
            getContent: async () => ({
              data: {
                sha: "existing-blob-sha-456",
              },
            }),
            createOrUpdateFileContents: async (payload) => {
              updatedPayload = payload;
              return {
                data: {
                  commit: {
                    sha: "updated-commit-sha-789",
                    html_url:
                      "https://github.com/octocat/cp-portfolio/commit/updated-commit-sha-789",
                  },
                },
              };
            },
          },
        },
      };

      const result = await upsertFile(
        {
          path: "leetcode/0001-two-sum/solution.cpp",
          content: "// faster code",
          message: (isUpdate) => (isUpdate ? "fix: update 0001 two-sum" : "feat"),
          allowUpdate: true,
        },
        mockOctokit
      );

      assert.equal(result.commitSha, "updated-commit-sha-789");
      assert.equal(result.updated, true);
      assert.equal(updatedPayload.sha, "existing-blob-sha-456");
      assert.equal(updatedPayload.message, "fix: update 0001 two-sum");
    });

    test("skips updating when file exists and allowUpdate is false", async () => {
      let writeCalled = false;

      const mockOctokit = {
        rest: {
          repos: {
            getContent: async () => ({
              data: {
                sha: "existing-blob-sha-456",
              },
            }),
            createOrUpdateFileContents: async () => {
              writeCalled = true;
            },
          },
        },
      };

      const result = await upsertFile(
        {
          path: "leetcode/0001-two-sum/solution.cpp",
          content: "// faster code",
          message: "update",
          allowUpdate: false,
        },
        mockOctokit
      );

      assert.equal(result.skipped, true);
      assert.equal(result.commitSha, null);
      assert.equal(writeCalled, false);
    });

    test("handles secondary rate limits with Retry-After header", async () => {
      const mockOctokit = {
        rest: {
          repos: {
            getContent: async () => {
              const err = new Error("You have exceeded a secondary rate limit");
              err.status = 403;
              err.response = {
                headers: {
                  "retry-after": "60",
                },
              };
              throw err;
            },
          },
        },
      };

      await assert.rejects(
        async () => {
          await upsertFile(
            {
              path: "leetcode/0001-two-sum/solution.cpp",
              content: "// code",
              message: "add",
            },
            mockOctokit
          );
        },
        (err) => {
          assert.equal(err.code, "GITHUB_FORBIDDEN");
          assert.equal(err.httpStatus, 403);
          assert.equal(err.retryAfter, 60);
          return true;
        }
      );
    });
  });

  describe("commitFiles (Git Data API)", () => {
    test("creates tree, commit, and updates ref atomically", async () => {
      let createdTree = null;
      let createdCommit = null;
      let updatedRef = null;

      const mockOctokit = {
        rest: {
          git: {
            getRef: async () => ({
              data: { object: { sha: "parent-commit-sha" } },
            }),
            getCommit: async () => ({
              data: { tree: { sha: "base-tree-sha" } },
            }),
            createTree: async ({ tree, base_tree }) => {
              createdTree = { tree, base_tree };
              return { data: { sha: "new-tree-sha" } };
            },
            createCommit: async ({ message, tree, parents }) => {
              createdCommit = { message, tree, parents };
              return { data: { sha: "atomic-commit-sha" } };
            },
            updateRef: async ({ ref, sha }) => {
              updatedRef = { ref, sha };
              return { data: { object: { sha } } };
            },
          },
        },
      };

      const result = await commitFiles(
        {
          files: [
            { path: "leetcode/0001-two-sum/solution.cpp", content: "// sol" },
            { path: "leetcode/0001-two-sum/README.md", content: "# README" },
            { path: "README.md", content: "# Index" },
          ],
          message: "feat(leetcode): add 0001 two-sum (cpp)",
        },
        mockOctokit
      );

      assert.equal(result.commitSha, "atomic-commit-sha");
      assert.ok(result.commitUrl.includes("atomic-commit-sha"));
      assert.equal(createdTree.base_tree, "base-tree-sha");
      assert.equal(createdTree.tree.length, 3);
      assert.equal(createdTree.tree[0].path, "leetcode/0001-two-sum/solution.cpp");
      assert.equal(createdCommit.message, "feat(leetcode): add 0001 two-sum (cpp)");
      assert.deepEqual(createdCommit.parents, ["parent-commit-sha"]);
      assert.equal(updatedRef.sha, "atomic-commit-sha");
    });
  });
});

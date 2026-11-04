import { test, describe } from "node:test";
import assert from "node:assert/strict";
import {
  renderSolutionFile,
  renderProblemReadme,
  renderCommitMessage,
  renderRootIndexReadme,
} from "../../src/render.service.js";

describe("Render Service", () => {
  describe("renderSolutionFile", () => {
    test("renders C++ solution with // comments and runtime/memory stats", () => {
      const rendered = renderSolutionFile({
        platform: "leetcode",
        problemKey: "1",
        title: "Two Sum",
        difficulty: "Easy",
        url: "https://leetcode.com/problems/two-sum/",
        language: "cpp",
        runtimeMs: 3,
        memoryMb: 11.2,
        runtimePercentile: 98.4,
        memoryPercentile: 74.1,
        code: "class Solution {};",
      });

      assert.match(rendered, /\/\/ Platform:\s+LeetCode/);
      assert.match(rendered, /\/\/ Problem:\s+1\. Two Sum \(Easy\)/);
      assert.match(rendered, /\/\/ URL:\s+https:\/\/leetcode\.com\/problems\/two-sum\//);
      assert.match(rendered, /\/\/ Language:\s+C\+\+/);
      assert.match(
        rendered,
        /\/\/ Runtime: 3 ms \(beats 98\.4%\)\s+Memory: 11\.2 MB \(beats 74\.1%\)/
      );
      assert.match(rendered, /\/\/ Synced by:\s+Algorithmic Portfolio Syncer/);
      assert.ok(rendered.endsWith("class Solution {};\n"));
    });

    test("renders Python solution with # comments", () => {
      const rendered = renderSolutionFile({
        platform: "codeforces",
        problemKey: "1352C",
        title: "K-th Not Divisible by n",
        difficulty: "1200",
        url: "https://codeforces.com/problemset/problem/1352/C",
        language: "python",
        runtimeMs: 46,
        memoryMb: 8.5,
        runtimePercentile: null,
        memoryPercentile: null,
        code: "print('hello')",
      });

      assert.match(rendered, /# Platform:\s+Codeforces/);
      assert.match(rendered, /# Problem:\s+1352C\. K-th Not Divisible by n \(1200\)/);
      assert.match(rendered, /# Language:\s+Python/);
      assert.match(rendered, /# Runtime: 46 ms\s+Memory: 8\.5 MB/);
      assert.match(rendered, /# Synced by:\s+Algorithmic Portfolio Syncer/);
      assert.ok(rendered.endsWith("print('hello')\n"));
    });
  });

  describe("renderProblemReadme", () => {
    test("renders problem README markdown with details and submissions table", () => {
      const readme = renderProblemReadme({
        platform: "leetcode",
        problemKey: "1",
        title: "Two Sum",
        difficulty: "Easy",
        url: "https://leetcode.com/problems/two-sum/",
        language: "cpp",
        runtimeMs: 3,
        memoryMb: 11.2,
        runtimePercentile: 98.4,
        memoryPercentile: 74.1,
        submittedAt: "2026-11-04T10:15:30.000Z",
      });

      assert.match(readme, /^# 1\. Two Sum/);
      assert.match(readme, /- \*\*Platform:\*\* LeetCode/);
      assert.match(readme, /- \*\*Difficulty:\*\* Easy/);
      assert.match(
        readme,
        /- \*\*URL:\*\* \[https:\/\/leetcode\.com\/problems\/two-sum\/\]\(https:\/\/leetcode\.com\/problems\/two-sum\/\)/
      );
      assert.match(readme, /## Submissions/);
      assert.match(
        readme,
        /\| C\+\+ \| 3 ms \(beats 98\.4%\) \| 11\.2 MB \(beats 74\.1%\) \| 2026-11-04T10:15:30\.000Z \|/
      );
    });
  });

  describe("renderCommitMessage", () => {
    test("renders feat commit message for new LeetCode addition", () => {
      const msg = renderCommitMessage({
        platform: "leetcode",
        problemKey: "1",
        slug: "two-sum",
        language: "cpp",
        isUpdate: false,
      });
      assert.equal(msg, "feat(leetcode): add 0001 two-sum (cpp)");
    });

    test("renders fix commit message for LeetCode update with faster solution", () => {
      const msg = renderCommitMessage({
        platform: "leetcode",
        problemKey: "1",
        slug: "two-sum",
        language: "cpp",
        isUpdate: true,
      });
      assert.equal(msg, "fix(leetcode): update 0001 two-sum (cpp) with faster solution");
    });

    test("renders feat commit message for Codeforces addition", () => {
      const msg = renderCommitMessage({
        platform: "codeforces",
        problemKey: "1352C",
        slug: "k-th-not-divisible-by-n",
        language: "python",
        isUpdate: false,
      });
      assert.equal(msg, "feat(codeforces): add 1352C k-th-not-divisible-by-n (python)");
    });
  });

  describe("renderRootIndexReadme", () => {
    test("renders statistics and catalog table with problem links", () => {
      const problems = [
        {
          problem_key: "1",
          slug: "two-sum",
          title: "Two Sum",
          platform: "leetcode",
          difficulty: "Easy",
          languages: "cpp,python",
          last_solved_at: "2026-11-04T10:15:30.000Z",
        },
        {
          problem_key: "15",
          slug: "3sum",
          title: "3Sum",
          platform: "leetcode",
          difficulty: "Medium",
          languages: "cpp",
          last_solved_at: "2026-11-04T11:00:00.000Z",
        },
        {
          problem_key: "1352C",
          slug: "k-th-not-divisible-by-n",
          title: "K-th Not Divisible by n",
          platform: "codeforces",
          difficulty: "1200",
          languages: "python",
          last_solved_at: "2026-11-04T12:00:00.000Z",
        },
      ];

      const md = renderRootIndexReadme(problems);

      assert.ok(md.includes("# 🚀 Algorithmic Portfolio"));
      assert.ok(md.includes("| **Total Solved** | **3** |"));
      assert.ok(md.includes("| **LeetCode** | **2** |"));
      assert.ok(md.includes("| ├─ Easy | 1 |"));
      assert.ok(md.includes("| ├─ Medium | 1 |"));
      assert.ok(md.includes("| **Codeforces** | **1** |"));
      assert.ok(md.includes("[Two Sum](leetcode/0001-two-sum/README.md)"));
      assert.ok(md.includes("[3Sum](leetcode/0015-3sum/README.md)"));
      assert.ok(md.includes("K-th Not Divisible by n"));
    });

    test("handles empty list gracefully", () => {
      const md = renderRootIndexReadme([]);
      assert.ok(md.includes("| **Total Solved** | **0** |"));
      assert.ok(md.includes("_No problems synchronized yet._"));
    });
  });
});

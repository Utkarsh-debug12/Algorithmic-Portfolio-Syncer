import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { renderSolutionFile, renderProblemReadme } from "../../src/render.service.js";

describe("Render Service - Complexity Formatting", () => {
  test("renders complexity line in C++ solution header when analysis is present", () => {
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
      analysis: {
        timeComplexity: "O(n)",
        spaceComplexity: "O(n)",
        explanation: "Hash table storage.",
      },
    });

    assert.ok(rendered.includes("// Complexity:  Time O(n)  |  Space O(n)   [LLM-estimated]"));
    assert.ok(rendered.includes("// Synced by:   Algorithmic Portfolio Syncer"));
  });

  test("renders complexity line in Python solution header when analysis is present", () => {
    const rendered = renderSolutionFile({
      platform: "leetcode",
      problemKey: "1",
      title: "Two Sum",
      difficulty: "Easy",
      url: "https://leetcode.com/problems/two-sum/",
      language: "python",
      code: "def twoSum(): pass",
      analysis: {
        timeComplexity: "O(n)",
        spaceComplexity: "O(n)",
      },
    });

    assert.ok(rendered.includes("# Complexity:  Time O(n)  |  Space O(n)   [LLM-estimated]"));
  });

  test("omits complexity line when analysis is null or empty", () => {
    const rendered = renderSolutionFile({
      platform: "leetcode",
      problemKey: "1",
      title: "Two Sum",
      difficulty: "Easy",
      url: "https://leetcode.com/problems/two-sum/",
      language: "cpp",
      code: "class Solution {};",
      analysis: null,
    });

    assert.equal(rendered.includes("Complexity:"), false);
  });

  test("renders complexity table and disclaimer in problem README when analysis is present", () => {
    const readme = renderProblemReadme({
      platform: "leetcode",
      problemKey: "1",
      title: "Two Sum",
      difficulty: "Easy",
      url: "https://leetcode.com/problems/two-sum/",
      language: "cpp",
      runtimeMs: 3,
      memoryMb: 11.2,
      analysis: {
        timeComplexity: "O(n)",
        spaceComplexity: "O(n)",
        explanation: "Single pass with hash map.",
      },
    });

    assert.ok(readme.includes("## Complexity"));
    assert.ok(readme.includes("| Time | O(n) |"));
    assert.ok(readme.includes("| Space | O(n) |"));
    assert.ok(readme.includes("> **Explanation:** Single pass with hash map."));
    assert.ok(
      readme.includes("> *Complexity annotations are LLM-generated and may be inaccurate.*")
    );
  });

  test("omits complexity section in README when analysis is null", () => {
    const readme = renderProblemReadme({
      platform: "leetcode",
      problemKey: "1",
      title: "Two Sum",
      difficulty: "Easy",
      url: "https://leetcode.com/problems/two-sum/",
      language: "cpp",
      analysis: null,
    });

    assert.equal(readme.includes("## Complexity"), false);
  });
});

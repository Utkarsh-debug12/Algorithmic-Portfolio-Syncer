import { test, describe } from "node:test";
import assert from "node:assert/strict";
import {
  getFileExtension,
  formatProblemFolder,
  getSolutionPath,
  getReadmePath,
} from "../../src/utils/paths.js";

describe("Paths Utility", () => {
  describe("getFileExtension", () => {
    test("maps cpp to cpp", () => {
      assert.equal(getFileExtension("cpp"), "cpp");
      assert.equal(getFileExtension("CPP"), "cpp");
      assert.equal(getFileExtension(" cpp "), "cpp");
    });

    test("maps python to py", () => {
      assert.equal(getFileExtension("python"), "py");
      assert.equal(getFileExtension("Python"), "py");
    });

    test("falls back to txt for unknown extensions", () => {
      assert.equal(getFileExtension("java"), "txt");
      assert.equal(getFileExtension(null), "txt");
    });
  });

  describe("formatProblemFolder", () => {
    test("pads leetcode problem keys to 4 digits", () => {
      assert.equal(formatProblemFolder("leetcode", "1", "two-sum"), "0001-two-sum");
      assert.equal(
        formatProblemFolder("leetcode", "42", "trapping-rain-water"),
        "0042-trapping-rain-water"
      );
      assert.equal(
        formatProblemFolder("leetcode", "1000", "minimum-cost-to-merge-stones"),
        "1000-minimum-cost-to-merge-stones"
      );
    });

    test("formats codeforces problem folders with contest and index", () => {
      assert.equal(
        formatProblemFolder("codeforces", "1352C", "k-th-not-divisible-by-n"),
        "1352C-k-th-not-divisible-by-n"
      );
    });

    test("cleans up special characters in slug", () => {
      assert.equal(formatProblemFolder("leetcode", "15", "3sum -- closest!"), "0015-3sum-closest");
    });
  });

  describe("getSolutionPath and getReadmePath", () => {
    test("constructs valid solution paths for LeetCode C++ and Python", () => {
      assert.equal(
        getSolutionPath("leetcode", "1", "two-sum", "cpp"),
        "leetcode/0001-two-sum/solution.cpp"
      );
      assert.equal(
        getSolutionPath("leetcode", "1", "two-sum", "python"),
        "leetcode/0001-two-sum/solution.py"
      );
    });

    test("constructs valid solution path for Codeforces", () => {
      assert.equal(
        getSolutionPath("codeforces", "1352C", "k-th-not-divisible-by-n", "cpp"),
        "codeforces/1352C-k-th-not-divisible-by-n/solution.cpp"
      );
    });

    test("constructs valid README paths", () => {
      assert.equal(getReadmePath("leetcode", "1", "two-sum"), "leetcode/0001-two-sum/README.md");
      assert.equal(
        getReadmePath("codeforces", "1352C", "k-th-not-divisible-by-n"),
        "codeforces/1352C-k-th-not-divisible-by-n/README.md"
      );
    });
  });
});

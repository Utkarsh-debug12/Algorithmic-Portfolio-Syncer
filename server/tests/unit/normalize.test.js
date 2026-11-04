import { test, describe } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  normalizeLanguage,
  parseRuntimeMs,
  parseMemoryMb,
  isLeetCodeAccepted,
  isCodeforcesAccepted,
  normalizeLeetCodePayload,
  normalizeCodeforcesPayload,
} from "../../../extension/shared/normalize.js";
import { submissionPayloadSchema } from "../../src/schemas/submission.schema.js";

describe("Extension Normalization & Success Gate", () => {
  describe("Success Gate Logic", () => {
    test("isLeetCodeAccepted strictly checks state === SUCCESS and status_msg === Accepted", () => {
      const accepted = JSON.parse(
        fs.readFileSync(
          path.resolve(import.meta.dirname, "../fixtures/leetcode-check-accepted.json"),
          "utf-8"
        )
      );
      assert.equal(isLeetCodeAccepted(accepted), true);

      const wrongAnswer = JSON.parse(
        fs.readFileSync(
          path.resolve(import.meta.dirname, "../fixtures/leetcode-check-wrong-answer.json"),
          "utf-8"
        )
      );
      assert.equal(isLeetCodeAccepted(wrongAnswer), false);

      const pending = JSON.parse(
        fs.readFileSync(
          path.resolve(import.meta.dirname, "../fixtures/leetcode-check-pending.json"),
          "utf-8"
        )
      );
      assert.equal(isLeetCodeAccepted(pending), false);

      assert.equal(isLeetCodeAccepted(null), false);
      assert.equal(isLeetCodeAccepted({}), false);
    });

    test("isCodeforcesAccepted checks for Accepted or OK verdicts", () => {
      assert.equal(isCodeforcesAccepted("Accepted"), true);
      assert.equal(isCodeforcesAccepted("ACCEPTED"), true);
      assert.equal(isCodeforcesAccepted("OK"), true);
      assert.equal(isCodeforcesAccepted("  Accepted  "), true);

      assert.equal(isCodeforcesAccepted("Wrong answer on test 3"), false);
      assert.equal(isCodeforcesAccepted("Time limit exceeded on test 1"), false);
      assert.equal(isCodeforcesAccepted("Compilation error"), false);
      assert.equal(isCodeforcesAccepted(""), false);
      assert.equal(isCodeforcesAccepted(null), false);
    });
  });

  describe("Language Normalization", () => {
    test("normalizes C++ dialect variants to 'cpp'", () => {
      assert.equal(normalizeLanguage("cpp"), "cpp");
      assert.equal(normalizeLanguage("c++"), "cpp");
      assert.equal(normalizeLanguage("C++"), "cpp");
      assert.equal(normalizeLanguage("GNU C++17 (64)"), "cpp");
      assert.equal(normalizeLanguage("Clang++20 Diagnostics"), "cpp");
    });

    test("normalizes Python dialect variants to 'python'", () => {
      assert.equal(normalizeLanguage("python"), "python");
      assert.equal(normalizeLanguage("Python3"), "python");
      assert.equal(normalizeLanguage("Python 3.8.10"), "python");
      assert.equal(normalizeLanguage("PyPy 3.9 (7.3.9)"), "python");
    });

    test("preserves unsupported languages in lowercase for server validation", () => {
      assert.equal(normalizeLanguage("Java"), "java");
      assert.equal(normalizeLanguage("Rust"), "rust");
      assert.equal(normalizeLanguage("Go"), "go");
    });
  });

  describe("Numeric Parsers", () => {
    test("parses runtime ms from numbers and strings", () => {
      assert.equal(parseRuntimeMs(3), 3);
      assert.equal(parseRuntimeMs("3 ms"), 3);
      assert.equal(parseRuntimeMs("46ms"), 46);
      assert.equal(parseRuntimeMs(null), null);
    });

    test("parses memory mb from numbers and strings", () => {
      assert.equal(parseMemoryMb(11.2), 11.2);
      assert.equal(parseMemoryMb("11.2 MB"), 11.2);
      assert.equal(parseMemoryMb("11.23 MB"), 11.2);
      assert.equal(parseMemoryMb(null), null);
    });
  });

  describe("Payload Normalization & Schema Conformance", () => {
    test("normalizes LeetCode fixture and satisfies submissionSchema", () => {
      const checkRes = JSON.parse(
        fs.readFileSync(
          path.resolve(import.meta.dirname, "../fixtures/leetcode-check-accepted.json"),
          "utf-8"
        )
      );

      const canonical = normalizeLeetCodePayload({
        submissionId: "1234567890",
        questionId: "1",
        slug: "two-sum",
        title: "Two Sum",
        difficulty: "Easy",
        tags: ["array", "hash-table"],
        lang: "C++",
        code: "class Solution {};",
        checkResult: checkRes,
        submittedAt: "2026-11-04T10:15:30.000Z",
        clientVersion: "0.1.0",
        userAgent: "Chrome/120",
      });

      assert.equal(canonical.platform, "leetcode");
      assert.equal(canonical.language, "cpp");
      assert.equal(canonical.result.runtimeMs, 3);
      assert.equal(canonical.result.memoryMb, 11.2);
      assert.equal(canonical.result.runtimePercentile, 98.4);
      assert.equal(canonical.result.memoryPercentile, 74.1);

      // Verify canonical object satisfies Zod validation schema
      const validation = submissionPayloadSchema.safeParse(canonical);
      assert.ok(validation.success, JSON.stringify(validation.error?.format()));
    });

    test("normalizes Codeforces fixture and satisfies submissionSchema", () => {
      const canonical = normalizeCodeforcesPayload({
        submissionId: "987654321",
        contestId: "1352",
        problemIndex: "C",
        title: "K-th Not Divisible by n",
        difficulty: "1200",
        tags: ["math", "binary-search"],
        lang: "Python 3.8",
        code: "print('solved')",
        timeConsumedMillis: 156,
        memoryConsumedBytes: 8808038, // ~8.4 MB
        submittedAt: "2026-11-04T10:15:30.000Z",
        clientVersion: "0.1.0",
        userAgent: "Chrome/120",
      });

      assert.equal(canonical.platform, "codeforces");
      assert.equal(canonical.problem.id, "1352C");
      assert.equal(canonical.language, "python");
      assert.equal(canonical.result.runtimeMs, 156);
      assert.equal(canonical.result.memoryMb, 8.4);

      // Verify canonical object satisfies Zod validation schema
      const validation = submissionPayloadSchema.safeParse(canonical);
      assert.ok(validation.success, JSON.stringify(validation.error?.format()));
    });
  });
});

import { test, describe } from "node:test";
import assert from "node:assert/strict";
import {
  formatCode,
  isBinaryAvailable,
  resolveBinaryPath,
} from "../../src/services/formatter.service.js";

describe("Formatter Service", () => {
  describe("Binary resolution", () => {
    test("detects installed binaries or returns false for non-existent ones", () => {
      assert.equal(isBinaryAvailable("non_existent_binary_12345"), false);
      assert.equal(resolveBinaryPath("non_existent_binary_12345"), null);
      assert.equal(isBinaryAvailable(null), false);
    });
  });

  describe("formatCode - C++", () => {
    test("formats unformatted C++ code using clang-format if available", async () => {
      const clangAvailable = isBinaryAvailable("/opt/homebrew/bin/clang-format");
      if (!clangAvailable) {
        // Skip live execution if binary not installed in this environment
        return;
      }

      const unformattedCpp = "int   main( ){ int   x=5;return  x ; }";
      const formatted = await formatCode({
        language: "cpp",
        code: unformattedCpp,
        clangFormatBin: "/opt/homebrew/bin/clang-format",
        clangFormatStyle: "Google",
      });

      assert.notEqual(formatted, unformattedCpp);
      assert.ok(formatted.includes("int x = 5;"));
      assert.ok(formatted.includes("return x;"));
    });

    test("fails open and returns original C++ code when binary is missing", async () => {
      const unformattedCpp = "int   main( ){ return  0 ; }";
      const result = await formatCode({
        language: "cpp",
        code: unformattedCpp,
        clangFormatBin: "/path/to/missing/clang-format",
      });

      assert.equal(result, unformattedCpp);
    });

    test("fails open when formatter process times out", async () => {
      const unformattedCpp = "int main() { return 0; }";
      // Point binary to `sleep` command with 10ms timeout
      const result = await formatCode({
        language: "cpp",
        code: unformattedCpp,
        clangFormatBin: "/bin/sleep",
        clangFormatStyle: "1", // sleeps for 1 sec
        timeoutMs: 15,
      });

      assert.equal(result, unformattedCpp);
    });
  });

  describe("formatCode - Python", () => {
    test("formats unformatted Python code using black if available", async () => {
      const blackBin = resolveBinaryPath("./analyzer/.venv/bin/black");
      if (!blackBin) {
        return;
      }

      const unformattedPy = "def  foo( a ,  b=1 ):\n    return  a+b\n";
      const formatted = await formatCode({
        language: "python",
        code: unformattedPy,
        blackBin,
      });

      assert.notEqual(formatted, unformattedPy);
      assert.equal(formatted, "def foo(a, b=1):\n    return a + b\n");
    });

    test("fails open and returns original Python code when black is missing", async () => {
      const unformattedPy = "def foo(a,b):\n return a+b";
      const result = await formatCode({
        language: "python",
        code: unformattedPy,
        blackBin: "/path/to/missing/black",
      });

      assert.equal(result, unformattedPy);
    });
  });

  describe("formatCode - Edge cases", () => {
    test("returns empty or invalid input as is", async () => {
      assert.equal(await formatCode({ language: "cpp", code: "" }), "");
      assert.equal(await formatCode({ language: "cpp", code: null }), null);
    });

    test("passes through unsupported languages without formatting", async () => {
      const javaCode = "public  class  Main {}";
      const result = await formatCode({ language: "java", code: javaCode });
      assert.equal(result, javaCode);
    });
  });
});

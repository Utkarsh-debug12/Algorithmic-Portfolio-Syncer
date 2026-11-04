import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { normalizeCode, computeCodeHash } from "../../src/utils/hash.js";

describe("Code Normalization and Hashing", () => {
  test("normalizes CRLF to LF and trims trailing whitespace per line", () => {
    const raw = "int main() {   \r\n    return 0;  \r\n}\r\n\r\n";
    const normalized = normalizeCode(raw);
    assert.equal(normalized, "int main() {\n    return 0;\n}\n");
  });

  test("produces identical hash for codes with different line endings and trailing spaces", () => {
    const code1 = "def solve():\n    print('hello')\n";
    const code2 = "def solve():   \r\n    print('hello')  \r\n\r\n";
    assert.equal(computeCodeHash(code1), computeCodeHash(code2));
  });

  test("produces different hash for semantically different code", () => {
    const code1 = "int a = 1;";
    const code2 = "int a = 2;";
    assert.notEqual(computeCodeHash(code1), computeCodeHash(code2));
  });
});

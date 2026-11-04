import crypto from "node:crypto";

export function normalizeCode(code) {
  if (typeof code !== "string") {
    return "";
  }
  // Standardize CRLF -> LF, strip trailing whitespace per line, trim and add single final newline
  const lines = code.replace(/\r\n|\r/g, "\n").split("\n");
  const trimmedLines = lines.map((line) => line.trimEnd());
  // Remove trailing blank lines
  while (trimmedLines.length > 0 && trimmedLines[trimmedLines.length - 1] === "") {
    trimmedLines.pop();
  }
  return trimmedLines.join("\n") + "\n";
}

export function computeCodeHash(code) {
  const normalized = normalizeCode(code);
  return crypto.createHash("sha256").update(normalized, "utf-8").digest("hex");
}

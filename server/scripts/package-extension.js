import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";

const repoRoot = path.resolve(import.meta.dirname, "../../");
const extensionDir = path.join(repoRoot, "extension");
const outputFile = path.join(repoRoot, "extension.zip");

if (fs.existsSync(outputFile)) {
  fs.unlinkSync(outputFile);
}

try {
  execSync(`cd "${extensionDir}" && zip -r "${outputFile}" . -x "*.DS_Store"`, {
    stdio: "inherit",
  });
  console.log(`\n✅ Successfully packaged extension: ${outputFile}`);
  console.log("   Ready for Chrome Web Store / Firefox Add-on distribution.");
} catch (err) {
  console.error("❌ Failed to create extension zip:", err.message);
  process.exit(1);
}

import { Octokit } from "@octokit/rest";
import { verifyAccess } from "../src/services/github.service.js";
import { config } from "../src/config.js";

async function main() {
  console.log("--------------------------------------------------");
  console.log("Algorithmic Portfolio Syncer - GitHub Verification");
  console.log("--------------------------------------------------");

  if (!config.GITHUB_TOKEN || config.GITHUB_TOKEN.includes("mock")) {
    console.warn("⚠️  GITHUB_TOKEN in .env appears to be empty or placeholder.");
    console.log("Please set a valid GitHub fine-grained PAT in .env.");
    process.exit(1);
  }

  console.log(`Checking repo: ${config.GITHUB_OWNER}/${config.GITHUB_REPO}...`);

  try {
    const res = await verifyAccess();
    console.log("✅ Authenticated as:", res.login);
    console.log("✅ Repository found:", res.repo);
    console.log("✅ Basic repository access:", res.canPush ? "GRANTED" : "DENIED");

    if (!res.canPush) {
      console.error("❌ Token does not have write/push permissions to this repository.");
      process.exit(1);
    }

    // Verify Contents: Read and write by testing file write
    const octokit = new Octokit({
      auth: config.GITHUB_TOKEN,
      headers: { "X-GitHub-Api-Version": "2022-11-28" },
    });

    console.log("Checking Contents write permission...");
    try {
      const testFile = await octokit.rest.repos.createOrUpdateFileContents({
        owner: config.GITHUB_OWNER,
        repo: config.GITHUB_REPO,
        path: ".aps-verify-write.tmp",
        message: "test: verify write permission [skip ci]",
        content: Buffer.from("verify").toString("base64"),
        branch: config.GITHUB_BRANCH || "main",
      });

      await octokit.rest.repos.deleteFile({
        owner: config.GITHUB_OWNER,
        repo: config.GITHUB_REPO,
        path: ".aps-verify-write.tmp",
        message: "test: cleanup verify file [skip ci]",
        sha: testFile.data.content.sha,
        branch: config.GITHUB_BRANCH || "main",
      });
      console.log("✅ Contents (Read and write) permission: GRANTED");
    } catch (writeErr) {
      if (writeErr.status === 403) {
        console.error("\n❌ FAILED: Token does not have 'Contents: Read and write' permission!");
        console.error("   Error: Resource not accessible by personal access token");
        console.error("\n👉 How to fix:");
        console.error(
          "   1. Go to GitHub -> Settings -> Developer settings -> Personal access tokens -> Fine-grained tokens"
        );
        console.error("   2. Click on your token");
        console.error("   3. Under 'Repository permissions', find 'Contents'");
        console.error("   4. Change from 'Read-only' to 'Access: Read and write'");
        console.error("   5. Click 'Save changes' at the bottom");
        process.exit(1);
      }
      throw writeErr;
    }

    console.log("\nAll GitHub checks passed! Ready to sync.");
    process.exit(0);
  } catch (err) {
    console.error("❌ Verification failed:", err.message);
    if (err.code) {
      console.error("   Error code:", err.code);
    }
    process.exit(1);
  }
}

main();

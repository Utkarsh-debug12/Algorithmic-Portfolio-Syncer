import fs from "node:fs";
import path from "node:path";
import { ingestSubmission } from "../src/services/ingest.service.js";
import { submissionPayloadSchema } from "../src/schemas/submission.schema.js";
import { queueService } from "../src/services/queue.service.js";
import { logger } from "../src/logger.js";

async function main() {
  const args = process.argv.slice(2);
  if (args.length === 0) {
    console.log("Usage: node scripts/backfill.js <path-to-submissions.json>");
    console.log("File format: JSON array of canonical submission payloads");
    process.exit(1);
  }

  const filePath = path.resolve(process.cwd(), args[0]);
  if (!fs.existsSync(filePath)) {
    console.error(`❌ File not found: ${filePath}`);
    process.exit(1);
  }

  console.log(`Reading submissions from: ${filePath}...`);
  const rawData = fs.readFileSync(filePath, "utf-8");
  let submissions;
  try {
    submissions = JSON.parse(rawData);
    if (!Array.isArray(submissions)) {
      throw new Error("Top-level JSON must be an array of submission payloads");
    }
  } catch (err) {
    console.error("❌ Failed to parse JSON:", err.message);
    process.exit(1);
  }

  console.log(`Found ${submissions.length} submission entries. Processing...\n`);

  let queuedCount = 0;
  let duplicateCount = 0;
  let invalidCount = 0;

  for (let i = 0; i < submissions.length; i++) {
    const raw = submissions[i];
    const validation = submissionPayloadSchema.safeParse(raw);

    if (!validation.success) {
      console.warn(
        `[${i + 1}/${submissions.length}] ⚠️ Invalid payload: ${validation.error.issues[0]?.message}`
      );
      invalidCount++;
      continue;
    }

    try {
      const result = ingestSubmission(validation.data);
      if (result.status === "duplicate") {
        duplicateCount++;
      } else if (result.status === "queued") {
        queuedCount++;
      }
    } catch (err) {
      console.error(`[${i + 1}/${submissions.length}] ❌ Ingest error: ${err.message}`);
      invalidCount++;
    }
  }

  console.log("\n--------------------------------------------------");
  console.log("Backfill Summary:");
  console.log(`  Total entries: ${submissions.length}`);
  console.log(`  Newly queued:  ${queuedCount}`);
  console.log(`  Duplicates:    ${duplicateCount}`);
  console.log(`  Invalid/Error: ${invalidCount}`);
  console.log("--------------------------------------------------");

  if (queuedCount > 0) {
    console.log("Processing queued jobs in background...");
    queueService.start();
  } else {
    process.exit(0);
  }
}

main().catch((err) => {
  logger.error(err);
  process.exit(1);
});

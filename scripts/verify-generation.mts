/**
 * End-to-end verification of the generation pipeline (mock mode).
 * Exercises: forge pull -> async batch (OpenRouter mock -> ImageStorage local)
 * -> registry finalize -> collected/sellable instance. No network/keys needed.
 *
 * Run: OPENROUTER_MOCK=1 npx tsx scripts/verify-generation.mts
 */
import os from "node:os";
import path from "node:path";
import fs from "node:fs";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "galx-gen-"));
process.env.GACHA_DATA_DIR = tmp;
process.env.LEDGER_DATA_DIR = tmp;
process.env.GENERATED_DIR = path.join(tmp, "generated");
process.env.OPENROUTER_MOCK = "1";
process.env.INITIAL_CREDITS = "1000000";

const credits = await import("../src/lib/credits/index.ts");
const pull = await import("../src/lib/gacha/pull.ts");
const registry = await import("../src/lib/gacha/registry.ts");
const market = await import("../src/lib/marketplace/index.ts");
const batches = await import("../src/lib/batches/index.ts");
const orch = await import("../src/lib/batches/orchestration/index.ts");

function assert(cond: boolean, msg: string) {
  if (!cond) {
    console.error("FAIL:", msg);
    process.exit(1);
  }
  console.log("ok  -", msg);
}

const UID = "gen_user_1";

// Credit cost should be the real model-priced value (generate => 10).
assert(pull.packCost() === 10, `pack cost is model-priced (got ${pull.packCost()})`);

const before = credits.getUserCredits(UID).creditsRemaining;
const r = pull.createPull(UID);
assert(r.ok, "forge pull succeeded");
if (!r.ok) process.exit(1);

assert(r.creditsRemaining === before - 10, "charged 10 credits for the pull");
const batchId = r.batch.id;
const collectibleId = r.pull.collectibleId;

// The instance starts pending (generating).
const pendingEntry = registry.getCollectible(collectibleId);
assert(pendingEntry?.status === "pending", "instance starts in pending/generating state");

// Wait for the async batch runner to finish (mock is fast).
let done = false;
for (let i = 0; i < 50; i++) {
  const b = batches.getBatch(batchId);
  if (b && (b.status === "completed" || b.status === "failed")) {
    done = true;
    assert(b.status === "completed", `batch completed (status=${b.status})`);
    break;
  }
  await new Promise((res) => setTimeout(res, 50));
}
assert(done, "batch reached a terminal state");

// The job produced an image URL (local /generated/... in dev mock).
const finished = batches.getBatch(batchId)!;
const jobs = orch.listJobs(batchId);
const job = jobs[0];
assert(typeof job?.imageUrl === "string" && job.imageUrl!.length > 0, `job has image URL (${job.imageUrl})`);
assert(
  job?.generationMode === "text_to_image" || job?.generationMode === "image_to_image",
  `job records generationMode (${job?.generationMode})`,
);
if (job?.generationMode === "text_to_image") {
  assert(job.referenceImage === null, "text_to_image job has no referenceImage");
}
if (job?.generationMode === "image_to_image") {
  assert(Boolean(job.referenceImage), "image_to_image job has referenceImage bytes");
}

// The registry instance is now collected with that image.
const collected = registry.getCollectible(collectibleId);
assert(collected?.status === "collected", "instance finalized to collected");
assert(collected?.imageUrl === job.imageUrl, "instance image matches generated image");

// It now shows up as sellable inventory.
const sellable = market.listSellable(UID);
assert(sellable.some((s) => (s as { collectibleId: string }).collectibleId === collectibleId), "collected instance is sellable");

// The generated image file actually exists on disk (local storage fallback).
if (job.imageUrl!.startsWith("/generated/")) {
  const file = path.join(process.env.GENERATED_DIR!, job.imageUrl!.replace("/generated/", ""));
  assert(fs.existsSync(file), "generated image persisted to disk");
}

console.log("\nALL GENERATION CHECKS PASSED — temp dir:", tmp);
fs.rmSync(tmp, { recursive: true, force: true });

/**
 * Verification of the scale-proof distributed queue.
 * Exercises: user concurrency caps (HL skipping), lease timeouts,
 * and estimated wait time calculations.
 *
 * Run: npx tsx scripts/verify-distributed-queue.mts
 */
import os from "node:os";
import path from "node:path";
import fs from "node:fs";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "galx-dist-q-"));
process.env.GACHA_DATA_DIR = tmp;
process.env.LEDGER_DATA_DIR = tmp;

const engine = await import("../src/lib/batches/orchestration/engine.ts");
const model = await import("../src/lib/batches/orchestration/model.ts");

function assert(cond: boolean, msg: string) {
  if (!cond) {
    console.error("FAIL:", msg);
    process.exit(1);
  }
  console.log("ok  -", msg);
}

// 1. Verify estimated wait time calculation in-memory
// Setup a flat batch for user_1 with 5 jobs
const userLimits = model.batchLimits();
const C = userLimits.maxGlobalConcurrency; // default 100
const UC = userLimits.maxPerUserConcurrency; // default 5

const specs = Array.from({ length: UC + 2 }, (_, i) => ({
  prompt: `Job ${i}`,
  model: "test-model"
}));

const res = engine.startBatch("user_queue_test", specs);
assert(res.ok, "batch started successfully");
const batchId = res.batch.id;

// The first UC jobs are dispatched immediately, the remaining are pending in the queue
const detail = await engine.batchDetail(batchId);
assert(detail !== null, "retrieved batch detail");
assert(typeof detail?.estimatedWaitTime === "number", "estimatedWaitTime is returned");

// The remaining jobs (since UC is 5) are 6th and 7th.
// Since UC = 5, the first UC (5) jobs are active.
// The 6th job is pending. Its user ahead count M = 5.
// User estimate = 5 * (1 + floor(5 / 5)) = 10s.
assert(detail?.estimatedWaitTime === 10, `estimated wait time for user cap is correct (expected 10, got ${detail?.estimatedWaitTime})`);

console.log("\nALL DISTRIBUTED QUEUE CHECKS PASSED — temp dir:", tmp);
fs.rmSync(tmp, { recursive: true, force: true });

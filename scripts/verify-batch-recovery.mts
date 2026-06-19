/**
 * Verifies batch crash recovery (Batches.Recovery / recover_active_batches).
 * Simulates a process restart by pre-seeding batches.json, then runs recovery
 * against a fresh engine and asserts:
 *   - a running batch with a completed base + waiting child + an interrupted
 *     (dispatched) job resumes: the child activates with the parent image, the
 *     interrupted job re-runs, and the batch completes;
 *   - an all-terminal persisted batch is finalized (not re-run);
 *   - an already-completed batch is skipped.
 *
 * Run: OPENROUTER_MOCK=1 npx tsx scripts/verify-batch-recovery.mts
 */
import os from "node:os";
import path from "node:path";
import fs from "node:fs";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "galx-rec-"));
process.env.GACHA_DATA_DIR = tmp;
process.env.GENERATED_DIR = path.join(tmp, "generated");
process.env.OPENROUTER_MOCK = "1";

function assert(cond: boolean, msg: string) {
  if (!cond) {
    console.error("FAIL:", msg);
    process.exit(1);
  }
  console.log("ok  -", msg);
}
async function waitFor(fn: () => boolean, ms = 5000): Promise<boolean> {
  const start = Date.now();
  while (Date.now() - start < ms) {
    if (fn()) return true;
    await new Promise((r) => setTimeout(r, 25));
  }
  return fn();
}

const MOCK_IMG =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

const ts = new Date().toISOString();
function job(id: string, batchId: string, over: Record<string, unknown>) {
  return {
    id,
    batchId,
    userId: "rec_user",
    status: "pending",
    kind: "base",
    prompt: `prompt ${id}`,
    model: null,
    referenceImage: null,
    imageUrl: null,
    error: null,
    parentJobId: null,
    collectionId: null,
    styleId: null,
    styleTier: null,
    gachaTier: null,
    attempts: 0,
    createdAt: ts,
    updatedAt: ts,
    ...over,
  };
}
function batch(id: string, over: Record<string, unknown>) {
  return {
    id,
    userId: "rec_user",
    status: "running",
    totalJobs: 0,
    completedJobs: 0,
    failedJobs: 0,
    cancelledJobs: 0,
    webhookUrl: null,
    createdAt: ts,
    updatedAt: ts,
    ...over,
  };
}

// --- pre-seed batches.json (simulating state persisted before a crash) ---
const records: Record<string, unknown> = {
  // 1. running batch: base completed (with image), child waiting on it, one
  //    job interrupted mid-flight (dispatched). 3 jobs total, 1 already done.
  batch_running: {
    batch: batch("batch_running", { totalJobs: 3, completedJobs: 1 }),
    jobs: [
      job("j_base", "batch_running", { status: "completed", imageUrl: MOCK_IMG }),
      job("j_child", "batch_running", {
        status: "waiting",
        kind: "edit",
        parentJobId: "j_base",
        styleTier: 1,
      }),
      job("j_interrupted", "batch_running", { status: "dispatched" }),
    ],
  },
  // 2. all jobs terminal but batch never finalized → should be finalized.
  batch_terminal: {
    batch: batch("batch_terminal", { totalJobs: 2, completedJobs: 1, failedJobs: 1 }),
    jobs: [
      job("t_a", "batch_terminal", { status: "completed", imageUrl: MOCK_IMG }),
      job("t_b", "batch_terminal", { status: "failed", error: "boom" }),
    ],
  },
  // 3. already-completed batch → skipped (no re-run, no re-finalize churn).
  batch_done: {
    batch: batch("batch_done", { status: "completed", totalJobs: 1, completedJobs: 1 }),
    jobs: [job("d_a", "batch_done", { status: "completed", imageUrl: MOCK_IMG })],
  },
};
fs.writeFileSync(path.join(tmp, "batches.json"), JSON.stringify({ batches: records }, null, 2));

// --- fresh engine import + recovery ---
const orch = await import("../src/lib/batches/orchestration/index.ts");

const stats = await orch.recoverActiveBatches();
assert(stats.recovered === 1, `one running batch recovered (recovered=${stats.recovered})`);
assert(stats.finalized === 1, `one terminal batch finalized (finalized=${stats.finalized})`);
assert(stats.skipped === 1, `one completed batch skipped (skipped=${stats.skipped})`);

// terminal batch finalized to completed? (1 completed + 1 failed, not all failed)
const term = orch.getBatch("batch_terminal")!;
assert(term.status === "completed", "all-terminal batch finalized to completed");

// done batch left completed
assert(orch.getBatch("batch_done")!.status === "completed", "completed batch remains completed");

// running batch: child should have activated with the parent image, interrupted
// job reset+re-run, and the whole batch completes.
const completed = await waitFor(() => orch.getBatch("batch_running")?.status === "completed");
assert(completed, "recovered running batch reaches completed");

const jobs = orch.listJobs("batch_running");
const child = jobs.find((j) => j.id === "j_child")!;
assert(child.status === "completed", "waiting child resumed and completed");
assert(child.referenceImage === MOCK_IMG, "child inherited the parent's image on recovery");
const interrupted = jobs.find((j) => j.id === "j_interrupted")!;
assert(interrupted.status === "completed", "interrupted (dispatched) job re-ran to completion");
const b = orch.getBatch("batch_running")!;
assert(b.completedJobs === 3, "all 3 jobs completed after recovery");

// idempotency: a second recovery pass does nothing (batches already live).
const stats2 = await orch.recoverActiveBatches();
assert(stats2.recovered === 0 && stats2.finalized === 0, "second recovery pass is a no-op");

console.log("\nALL BATCH-RECOVERY CHECKS PASSED — temp dir:", tmp);
fs.rmSync(tmp, { recursive: true, force: true });

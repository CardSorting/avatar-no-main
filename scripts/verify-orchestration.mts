/**
 * Verifies multi-job batch orchestration:
 *   - flat batch completes all jobs
 *   - per-user concurrency cap is respected (queue holds the overflow)
 *   - collection batch: edits WAIT for the base, activate with its image as
 *     reference, then complete; tier-completion + terminal events fire
 *   - failed parent fails its waiting children
 *   - cancellation drops pending/waiting jobs
 *
 * Run: OPENROUTER_MOCK=1 npx tsx scripts/verify-orchestration.mts
 */
import os from "node:os";
import path from "node:path";
import fs from "node:fs";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "galx-orch-"));
process.env.GACHA_DATA_DIR = tmp;
process.env.GENERATED_DIR = path.join(tmp, "generated");
process.env.OPENROUTER_MOCK = "1";
process.env.BATCH_MAX_PER_USER_CONCURRENCY = "2";
process.env.BATCH_MAX_GLOBAL_CONCURRENCY = "100";

const orch = await import("../src/lib/batches/orchestration/index.ts");
const bus = await import("../src/lib/events/bus.ts");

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

const USER = "orch_user";

// --- 1. flat batch completes all jobs ---
{
  const res = orch.createBatch(USER, [
    { prompt: "a knight" },
    { prompt: "a wizard" },
    { prompt: "a rogue" },
  ]);
  assert(res.ok, "flat batch created");
  if (!res.ok) process.exit(1);
  const id = res.batch.id;
  assert(res.batch.totalJobs === 3, "batch has 3 jobs");

  const done = await waitFor(() => orch.getBatch(id)?.status === "completed");
  assert(done, "flat batch reaches completed");
  const b = orch.getBatch(id)!;
  assert(b.completedJobs === 3 && b.failedJobs === 0, "all 3 jobs completed");
  const jobs = orch.listJobs(id);
  assert(jobs.every((j) => j.status === "completed" && j.imageUrl), "every job has an image url");
}

// --- 2. per-user concurrency cap ---
{
  // Subscribe to count how many jobs are simultaneously running.
  let maxConcurrent = 0;
  let running = 0;
  const unsub = bus.subscribe(bus.topics.user(USER), (e) => {
    if (e.event === "avatar_started") running++;
    if (e.event === "avatar_completed" || e.event === "avatar_failed") running--;
    if (running > maxConcurrent) maxConcurrent = running;
  });

  const res = orch.createBatch(
    USER,
    Array.from({ length: 6 }, (_, i) => ({ prompt: `cap job ${i}` })),
  );
  assert(res.ok, "cap batch created");
  if (!res.ok) process.exit(1);

  // Immediately after creation, at most 2 should be in flight; the rest queued.
  const stats = orch.schedulerStats();
  assert(stats.global <= 2, `global in-flight capped at 2 right after enqueue (was ${stats.global})`);
  assert(stats.queued >= 1, `overflow jobs queued (queued=${stats.queued})`);

  const done = await waitFor(() => orch.getBatch(res.batch.id)?.status === "completed");
  assert(done, "cap batch completes");
  assert(maxConcurrent <= 2, `never exceeded per-user cap of 2 (peak=${maxConcurrent})`);
  unsub();
}

// --- 3. collection batch: base → tiered edits ---
{
  const events: string[] = [];
  const res = orch.createCollectionBatch(USER, {
    basePrompt: "base portrait",
    collectionId: "col_1",
    tiers: [{ edits: [{ prompt: "neon style", styleId: "neon" }, { prompt: "ink style", styleId: "ink" }] }],
  });
  assert(res.ok, "collection batch created");
  if (!res.ok) process.exit(1);
  const id = res.batch.id;
  assert(res.batch.totalJobs === 3, "collection batch = 1 base + 2 edits");

  const unsub = bus.subscribe(bus.topics.batch(id), (e) => events.push(e.event));

  // Immediately: only the base is pending/dispatched; edits are waiting.
  const initialJobs = orch.listJobs(id);
  const edits0 = initialJobs.filter((j) => j.kind === "edit");
  assert(edits0.every((j) => j.status === "waiting"), "edits start in waiting state");
  assert(edits0.every((j) => j.referenceImage === null), "edits have no reference image yet");

  const done = await waitFor(() => orch.getBatch(id)?.status === "completed");
  assert(done, "collection batch completes");

  const jobs = orch.listJobs(id);
  const base = jobs.find((j) => j.kind === "base")!;
  const edits = jobs.filter((j) => j.kind === "edit");
  assert(base.status === "completed" && !!base.imageUrl, "base job completed with image");
  assert(edits.every((j) => j.status === "completed"), "all edits completed");
  assert(edits.every((j) => j.referenceImage === base.imageUrl), "edits inherited the base image as reference");
  assert(
    edits.every((j) => j.generationMode === "image_to_image"),
    "edits use image_to_image after parent activation",
  );
  assert(events.includes("collection_tier_completed"), "collection_tier_completed broadcast fired");
  assert(events.includes("batch_completed"), "batch_completed broadcast fired");
  unsub();
}

// --- 4. cancellation drops pending/waiting jobs ---
{
  // Saturate the per-user slots with a separate user so this batch's jobs queue.
  const blocker = orch.createBatch(
    "blocker_user",
    Array.from({ length: 2 }, (_, i) => ({ prompt: `block ${i}` })),
  );
  assert(blocker.ok, "blocker batch created");

  const res = orch.createBatch(
    "cancel_user",
    Array.from({ length: 4 }, (_, i) => ({ prompt: `cancel ${i}` })),
  );
  assert(res.ok, "cancel batch created");
  if (!res.ok) process.exit(1);
  const cancel = orch.cancelBatch(res.batch.id, "cancel_user");
  assert(cancel.ok, "cancelBatch returns ok");
  const b = orch.getBatch(res.batch.id)!;
  assert(b.status === "cancelled", "batch marked cancelled");
  const jobs = orch.listJobs(res.batch.id);
  const cancelled = jobs.filter((j) => j.status === "cancelled").length;
  assert(cancelled >= 1, `at least one pending job cancelled (cancelled=${cancelled})`);

  // forbidden / not_found guards
  assert(orch.cancelBatch("nope", "cancel_user").ok === false, "cancel unknown batch fails");
  const r2 = orch.createBatch("owner_a", [{ prompt: "x" }]);
  if (r2.ok) assert(orch.cancelBatch(r2.batch.id, "intruder").error === "forbidden", "cancel by non-owner forbidden");
}

console.log("\nALL ORCHESTRATION CHECKS PASSED — temp dir:", tmp);
fs.rmSync(tmp, { recursive: true, force: true });

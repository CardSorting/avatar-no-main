/**
 * Verification of gacha pull batch recovery under the unified orchestration engine.
 * Exercises: forge pull -> batch saved to batches.json -> simulate restart -> hydrate & recover
 * -> batch re-run to completion -> registry finalized.
 *
 * Run: OPENROUTER_MOCK=1 npx tsx scripts/verify-legacy-recovery.mts
 */
import os from "node:os";
import path from "node:path";
import fs from "node:fs";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "galx-leg-rec-"));
process.env.GACHA_DATA_DIR = tmp;
process.env.LEDGER_DATA_DIR = tmp;
process.env.GENERATED_DIR = path.join(tmp, "generated");
process.env.OPENROUTER_MOCK = "1";
process.env.INITIAL_CREDITS = "1000000";

const credits = await import("../src/lib/credits/index.ts");
const pull = await import("../src/lib/gacha/pull.ts");
const registry = await import("../src/lib/gacha/registry.ts");
const batches = await import("../src/lib/batches/index.ts");
const engine = await import("../src/lib/batches/orchestration/engine.ts");
const store = await import("../src/lib/store.ts");

function assert(cond: boolean, msg: string) {
  if (!cond) {
    console.error("FAIL:", msg);
    process.exit(1);
  }
  console.log("ok  -", msg);
}

const UID = "leg_rec_user_1";

// 1. Trigger a forge pull (this creates a pending batch and registry collectible)
const before = credits.getUserCredits(UID).creditsRemaining;
const r = pull.createPull(UID);
assert(r.ok, "forge pull succeeded");
if (!r.ok) process.exit(1);

const batchId = r.batch.id;
const collectibleId = r.pull.collectibleId;

// Verify batch file exists
const batchesFile = path.join(tmp, "batches.json");
assert(fs.existsSync(batchesFile), "batches.json was created");

// 2. Simulate server restart by clearing in-memory states
const initialBatch = batches.getBatch(batchId);
assert(initialBatch !== undefined, "batch loaded from batches.json");

// We'll set the batch status in the file to "running" to simulate it got cut off mid-flight
const records = JSON.parse(fs.readFileSync(batchesFile, "utf8")) as { batches: Record<string, any> };
records.batches[batchId].batch.status = "running";
records.batches[batchId].jobs[0].status = "dispatched";
fs.writeFileSync(batchesFile, JSON.stringify(records, null, 2));

// Reset in-memory maps in orchestration engine (we simulate new process start)
engine.resetEngine();

// Also reset registry state so it hydrates from disk
(registry as any).clearInMemoryState();

assert(batches.getBatch(batchId) === undefined, "simulated process restart: in-memory batch is gone");

// 3. Trigger hydration and recovery
await store.ensureHydrated();

// Verify it got recovered
const recoveredBatch = batches.getBatch(batchId);
assert(recoveredBatch !== undefined, "batch recovered into memory");
assert(recoveredBatch?.status === "running" || recoveredBatch?.status === "pending" || recoveredBatch?.status === "completed", "recovered batch is active");

// 4. Wait for it to complete
let done = false;
for (let i = 0; i < 50; i++) {
  const b = batches.getBatch(batchId);
  if (b && (b.status === "completed" || b.status === "failed")) {
    done = true;
    assert(b.status === "completed", `recovered batch completed successfully (status=${b.status})`);
    break;
  }
  await new Promise((res) => setTimeout(res, 50));
}
assert(done, "recovered batch reached terminal state");

// 5. Verify the registry instance got finalized
const collected = registry.getCollectible(collectibleId);
assert(collected?.status === "collected", "recovered batch finalized the registry instance to collected");
assert(typeof collected?.imageUrl === "string" && collected.imageUrl.length > 0, "finalized collectible has image URL");

console.log("\nALL LEGACY RECOVERY CHECKS PASSED — temp dir:", tmp);
fs.rmSync(tmp, { recursive: true, force: true });

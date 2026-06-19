/**
 * Live generation E2E — real OpenRouter + B2/CDN (uses .env credentials).
 * Isolated temp data dir; charges real API credits.
 *
 * Run: npx tsx scripts/verify-generation-live.mts
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

function loadEnvFile(filePath: string): void {
  if (!fs.existsSync(filePath)) return;
  for (const line of fs.readFileSync(filePath, "utf8").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!process.env[key]) process.env[key] = value;
  }
}

const root = path.resolve(import.meta.dirname, "..");
loadEnvFile(path.join(root, ".env"));
loadEnvFile(path.join(root, ".env.local"));

delete process.env.OPENROUTER_MOCK;

if (!process.env.OPENROUTER_API_KEY?.trim()) {
  console.error("FAIL: OPENROUTER_API_KEY is required (set in .env)");
  process.exit(1);
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "galx-live-"));
process.env.GACHA_DATA_DIR = tmp;
process.env.LEDGER_DATA_DIR = tmp;
process.env.GENERATED_DIR = path.join(tmp, "generated");
process.env.INITIAL_CREDITS = "1000000";

const UID = "live_gen_user";

function assert(cond: boolean, msg: string) {
  if (!cond) {
    console.error("FAIL:", msg);
    process.exit(1);
  }
  console.log("ok  -", msg);
}

console.log("Live generation test (OpenRouter + B2)");
console.log("  temp dir:", tmp);
console.log("  B2 bucket:", process.env.B2_BUCKET ?? "(not set — local /generated/)");
console.log("  CDN root:", process.env.B2_PUBLIC_URL ?? "(none)");
console.log("");

const credits = await import("../src/lib/credits/index.ts");
const pull = await import("../src/lib/gacha/pull.ts");
const registry = await import("../src/lib/gacha/registry.ts");
const batches = await import("../src/lib/batches/index.ts");
const orch = await import("../src/lib/batches/orchestration/index.ts");

const started = Date.now();
const r = pull.createPull(UID);
assert(r.ok, `forge pull succeeded (${!r.ok ? (r as { error: string }).error : ""})`);
if (!r.ok) process.exit(1);

const batchId = r.batch.id;
const collectibleId = r.pull.collectibleId;
console.log("  batch:", batchId);
console.log("  collectible:", collectibleId);
console.log("  character:", r.pull.displayName);
console.log("  waiting for OpenRouter…");

const TIMEOUT_MS = 180_000;
let terminal = false;
while (Date.now() - started < TIMEOUT_MS) {
  const b = batches.getBatch(batchId);
  if (b?.status === "completed" || b?.status === "failed") {
    terminal = true;
    if (b.status === "failed") {
      const jobs = orch.listJobs(batchId);
      const err = jobs.find((j) => j.error)?.error ?? "unknown";
      console.error("FAIL: batch failed —", err);
      process.exit(1);
    }
    break;
  }
  await new Promise((res) => setTimeout(res, 500));
}

assert(terminal, `batch reached terminal state within ${TIMEOUT_MS / 1000}s`);

const jobs = orch.listJobs(batchId);
const job = jobs[0];
assert(Boolean(job?.imageUrl), `job has image URL (${job?.imageUrl ?? "none"})`);

const collected = registry.getCollectible(collectibleId);
assert(collected?.status === "collected", "registry finalized to collected");
assert(collected?.imageUrl === job!.imageUrl, "collectible image matches job");

const elapsed = ((Date.now() - started) / 1000).toFixed(1);
console.log("");
console.log("SUCCESS — live generation completed in", elapsed + "s");
console.log("  imageUrl:", job!.imageUrl);
console.log("  prompt:", job!.prompt?.slice(0, 120) + (job!.prompt!.length > 120 ? "…" : ""));

if (job!.imageUrl!.startsWith("http")) {
  try {
    const res = await fetch(job!.imageUrl!, { method: "HEAD" });
    console.log("  CDN HEAD:", res.status, res.headers.get("content-type"));
    assert(res.ok, `CDN URL reachable (${res.status})`);
  } catch (e) {
    console.error("FAIL: CDN HEAD request failed —", String(e));
    process.exit(1);
  }
}

console.log("\nTemp data preserved for inspection:", tmp);

/**
 * Verifies the per-user gacha welfare logic (pity / spark / sr_floor).
 * Pure logic over a temp data dir — no network, no real pulls.
 *
 * Run: npx tsx scripts/verify-welfare.mts
 */
import os from "node:os";
import path from "node:path";
import fs from "node:fs";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "galx-welfare-"));
process.env.GACHA_DATA_DIR = tmp;

const w = await import("../src/lib/gacha/welfare.ts");

function assert(cond: boolean, msg: string) {
  if (!cond) {
    console.error("FAIL:", msg);
    process.exit(1);
  }
  console.log("ok  -", msg);
}

// --- guests get empty/no guarantees ---
assert(w.getPity(null).totalPulls === 0, "guest pity is empty");
assert(w.sparkGuaranteeActive(null) === false, "guest has no spark guarantee");
assert(w.srFloorGuaranteeActive(null) === false, "guest has no sr-floor guarantee");

// --- pity counters increment and reset by tier ---
const U = "welfare_user";
for (let i = 0; i < 5; i++) w.recordWelfarePull(U, "r");
let p = w.getPity(U);
assert(p.pullsSinceSsr === 5 && p.pullsSinceUr === 5 && p.pullsSinceSr === 5, "R pulls increment all pity counters");

w.recordWelfarePull(U, "sr");
p = w.getPity(U);
assert(p.pullsSinceSr === 0, "SR resets the SR-drought counter");
assert(p.pullsSinceSsr === 0, "SR resets SSR counter (SR+ counts)");
assert(p.pullsSinceUr === 6, "SR does NOT reset the UR counter");

w.recordWelfarePull(U, "ur");
p = w.getPity(U);
assert(p.pullsSinceUr === 0 && p.pullsSinceSsr === 0, "UR resets both SSR and UR counters");

// --- soft pity weight multiplier rises after soft start ---
{
  const below = w.pityWeightMultiplier({ pullsSinceSsr: 10, pullsSinceUr: 0, pullsSinceSr: 0, totalPulls: 10 }, "ssr");
  assert(below === 1.0, "no SSR soft-pity boost before soft start (75)");
  const at = w.pityWeightMultiplier({ pullsSinceSsr: 75, pullsSinceUr: 0, pullsSinceSr: 0, totalPulls: 75 }, "ssr");
  assert(at === 1.0, "SSR soft-pity multiplier is 1.0 exactly at soft start");
  const mid = w.pityWeightMultiplier({ pullsSinceSsr: 82, pullsSinceUr: 0, pullsSinceSr: 0, totalPulls: 82 }, "ssr");
  assert(mid > 1.0 && mid < 5.0, `SSR soft-pity multiplier ramps up mid-soft (${mid.toFixed(2)})`);
}

// --- hard pity forces a tier on the threshold pull ---
{
  assert(w.forcedTier({ pullsSinceSsr: 88, pullsSinceUr: 50, pullsSinceSr: 0, totalPulls: 88 }) === null, "no force below hard SSR (90)");
  assert(w.forcedTier({ pullsSinceSsr: 89, pullsSinceUr: 50, pullsSinceSr: 0, totalPulls: 89 }) === "ssr", "SSR forced on the 90th pull");
  assert(w.forcedTier({ pullsSinceSsr: 89, pullsSinceUr: 199, pullsSinceSr: 0, totalPulls: 199 }) === "ur", "UR takes priority at hard UR (200)");
}

// --- drought relief after 20 R pulls ---
{
  const D = "drought_user";
  for (let i = 0; i < 20; i++) w.recordWelfarePull(D, "r");
  const dp = w.getPity(D);
  assert(w.droughtActive(dp), "drought active after 20 R pulls");
  assert(w.pityWeightMultiplier(dp, "sr") === 2.5, "SR weight x2.5 during drought");
  assert(w.pityWeightMultiplier(dp, "ssr") > 1.0, "SSR gets drought relief too");
}

// --- spark builds to threshold then guarantees + consumes ---
{
  const S = "spark_user";
  for (let i = 0; i < 10; i++) w.recordWelfarePull(S, "r"); // 10 non-SSR pulls
  assert(w.sparkGuaranteeActive(S), "spark guarantee ready at 10 points");
  // The next pull consumes the guarantee (resets to 0) regardless of tier.
  w.recordWelfarePull(S, "sr");
  assert(w.sparkGuaranteeActive(S) === false, "spark guarantee consumed on next pull");
  const sum = w.welfareSummary(S);
  assert(sum.spark.totalSparkTriggers === 1, "spark trigger counted");
}

// --- spark resets early on a natural SSR ---
{
  const S2 = "spark_user2";
  for (let i = 0; i < 5; i++) w.recordWelfarePull(S2, "r");
  w.recordWelfarePull(S2, "ssr"); // natural SSR resets spark points
  assert(w.welfareSummary(S2).spark.points === 0, "natural SSR resets spark points");
}

// --- sr floor builds to threshold then guarantees + consumes ---
{
  const F = "floor_user";
  for (let i = 0; i < 10; i++) w.recordWelfarePull(F, "r");
  assert(w.srFloorGuaranteeActive(F), "sr-floor guarantee ready at 10 points");
  w.recordWelfarePull(F, "r"); // consumes (guaranteeUsed resets to 0)
  assert(w.srFloorGuaranteeActive(F) === false, "sr-floor guarantee consumed");
  assert(w.welfareSummary(F).srFloor.totalFloorTriggers === 1, "sr-floor trigger counted");
}

// --- sr floor resets on a natural SR ---
{
  const F2 = "floor_user2";
  for (let i = 0; i < 4; i++) w.recordWelfarePull(F2, "r");
  w.recordWelfarePull(F2, "sr");
  assert(w.welfareSummary(F2).srFloor.points === 0, "natural SR resets sr-floor points");
}

// --- summary shape ---
{
  const sum = w.welfareSummary(U);
  assert(typeof sum.pity.nextHardPity === "string", "summary has nextHardPity label");
  assert(sum.pity.hardSsrAt === 90 && sum.pity.hardUrAt === 200, "summary reports hard thresholds");
  assert(sum.spark.threshold === 10 && sum.srFloor.threshold === 10, "summary reports welfare thresholds");
}

console.log("\nALL WELFARE CHECKS PASSED — temp dir:", tmp);
fs.rmSync(tmp, { recursive: true, force: true });

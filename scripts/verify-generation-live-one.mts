/**
 * Live generation for one catalog character (default: moon_priestess mystery pull).
 * Verifies text_to_image mode, null reference, OpenRouter + B2/CDN.
 *
 * Run: npx tsx scripts/verify-generation-live-one.mts
 * Run: CHARACTER_ID=arcane_scholar npx tsx scripts/verify-generation-live-one.mts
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

const CHARACTER_ID = process.env.CHARACTER_ID?.trim() || "moon_priestess";
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "galx-live-one-"));
process.env.GACHA_DATA_DIR = tmp;
process.env.LEDGER_DATA_DIR = tmp;
process.env.GENERATED_DIR = path.join(tmp, "generated");
process.env.INITIAL_CREDITS = "1000000";

const UID = "live_one_user";

function assert(cond: boolean, msg: string) {
  if (!cond) {
    console.error("FAIL:", msg);
    process.exit(1);
  }
  console.log("ok  -", msg);
}

console.log("Live single-character generation test");
console.log("  character:", CHARACTER_ID);
console.log("  temp dir:", tmp);
console.log("  B2 bucket:", process.env.B2_BUCKET ?? "(local)");
console.log("  CDN root:", process.env.B2_PUBLIC_URL ?? "(none)");
console.log("");

const { findCharacter, loadIndex } = await import("../src/lib/gacha/catalog.ts");
const { resolvePullGenerationSpec } = await import("../src/lib/gacha/generation-spec.ts");
const { isMysteryPlaceholderPortrait } = await import("../src/lib/gacha/mystery-portrait.ts");
const { claimInstance, attachBatch } = await import("../src/lib/gacha/registry.ts");
const { createBatch } = await import("../src/lib/batches/orchestration/index.ts");
const { listJobs } = await import("../src/lib/batches/orchestration/index.ts");
const { getBatch } = await import("../src/lib/batches/index.ts");
const { getCollectible } = await import("../src/lib/gacha/registry.ts");
const { spendCredits, getUserCredits } = await import("../src/lib/credits/index.ts");
const { packCost } = await import("../src/lib/gacha/pull.ts");

const character = findCharacter(CHARACTER_ID);
assert(Boolean(character), `${CHARACTER_ID} exists in catalog`);
if (!character) process.exit(1);

const variation = character.variations[0];
assert(Boolean(variation), `${CHARACTER_ID} has at least one variation`);

const spec = resolvePullGenerationSpec(character, variation);
assert(!("error" in spec), `generation spec resolved (${"error" in spec ? spec.error : "ok"})`);
if ("error" in spec) process.exit(1);

const mystery = isMysteryPlaceholderPortrait(character.imagePath);
console.log("  portrait kind:", spec.portraitKind, mystery ? "(mystery ? catalog)" : "(custom art)");
console.log("  generation mode:", spec.mode);
console.log("  reference image:", spec.referenceImage ? "present" : "null (text-to-image)");
console.log("  prompt preview:", spec.prompt.slice(0, 100) + (spec.prompt.length > 100 ? "…" : ""));
console.log("");

assert(spec.mode === "text_to_image" ? spec.referenceImage === null : Boolean(spec.referenceImage), "mode/reference aligned");

const index = loadIndex();
const cost = packCost();
const creditsBefore = getUserCredits(UID).creditsRemaining;
const spent = spendCredits(UID, cost, { model: index.model, requestId: `live_one_${CHARACTER_ID}`, action: "forge_pull" });
assert(spent.ok, "credits charged");

const displayName = `${character.name} — ${variation.name}`;
const collectibleId = claimInstance(character.id, variation.id, UID, {
  displayName,
  characterName: character.name,
  variationName: variation.name,
  gachaTier: variation.gachaTier ?? "r",
});
assert(Boolean(collectibleId), "instance claimed");
if (!collectibleId) process.exit(1);

const batchRes = createBatch(
  UID,
  [
    {
      prompt: spec.prompt,
      model: index.model,
      gachaTier: variation.gachaTier ?? "r",
      referenceImage: spec.referenceImage,
      generationMode: spec.mode,
      characterId: spec.characterId,
      variationId: spec.variationId,
    },
  ],
  { creditCost: cost, pullId: `live_one_${CHARACTER_ID}` },
);
assert(batchRes.ok, `batch created (${!batchRes.ok ? batchRes.error : batchRes.batch.id})`);
if (!batchRes.ok) process.exit(1);

attachBatch(collectibleId, batchRes.batch.id);
console.log("  batch:", batchRes.batch.id);
console.log("  collectible:", collectibleId);
console.log("  waiting for OpenRouter…");

const started = Date.now();
const TIMEOUT_MS = 180_000;
let terminal = false;
while (Date.now() - started < TIMEOUT_MS) {
  const b = getBatch(batchRes.batch.id);
  if (b?.status === "completed" || b?.status === "failed") {
    terminal = true;
    if (b.status === "failed") {
      const jobs = listJobs(batchRes.batch.id);
      console.error("FAIL: batch failed —", jobs.find((j) => j.error)?.error ?? "unknown");
      process.exit(1);
    }
    break;
  }
  await new Promise((res) => setTimeout(res, 500));
}

assert(terminal, `batch terminal within ${TIMEOUT_MS / 1000}s`);

const job = listJobs(batchRes.batch.id)[0];
assert(Boolean(job?.imageUrl), `job has imageUrl (${job?.imageUrl ?? "none"})`);
assert(job!.generationMode === spec.mode, `job generationMode is ${spec.mode}`);
assert(job!.referenceImage === spec.referenceImage, "job referenceImage matches spec");
assert(!job!.prompt.includes("Transform this portrait") || spec.mode === "image_to_image", "prompt matches mode");

const collected = getCollectible(collectibleId);
assert(collected?.status === "collected", "registry finalized");
assert(collected?.imageUrl === job!.imageUrl, "collectible image matches job");

const elapsed = ((Date.now() - started) / 1000).toFixed(1);
console.log("");
console.log("SUCCESS —", character.name, "—", variation.name, "in", elapsed + "s");
console.log("  imageUrl:", job!.imageUrl);
console.log("  credits spent:", creditsBefore - getUserCredits(UID).creditsRemaining);

if (job!.imageUrl!.startsWith("http")) {
  const head = await fetch(job!.imageUrl!, { method: "HEAD" });
  console.log("  CDN HEAD:", head.status, head.headers.get("content-type"));
  assert(head.ok, `CDN reachable (${head.status})`);
}

console.log("\nTemp data:", tmp);

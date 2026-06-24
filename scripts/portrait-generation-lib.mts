import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

export const root = path.resolve(import.meta.dirname, "..");
export const mediaDir = path.join(root, "collection/gacha/media");
export const progressPath = path.join(root, ".tmp/gacha/portrait-generation-progress.json");
export const claimsDir = path.join(root, ".tmp/gacha/portrait-claims");

export type PortraitCandidate = {
  characterId: string;
  recipeId: string;
  prompt: string;
  category: string;
};

export type PortraitProgress = { completed: string[]; failed: Record<string, string> };

export type PortraitRunResult =
  | { ok: true; characterId: string; elapsedSec: number; modelId: string; remaining: number }
  | { ok: false; characterId?: string; error: string; remaining: number }
  | { ok: true; done: true; remaining: 0 };

export function loadEnv(): void {
  for (const file of [path.join(root, ".env"), path.join(root, ".env.local")]) {
    if (!fs.existsSync(file)) continue;
    for (const line of fs.readFileSync(file, "utf8").split("\n")) {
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
}

export function loadProgress(): PortraitProgress {
  if (!fs.existsSync(progressPath)) return { completed: [], failed: {} };
  try {
    const json = JSON.parse(fs.readFileSync(progressPath, "utf8")) as PortraitProgress;
    return { completed: json.completed ?? [], failed: json.failed ?? {} };
  } catch {
    return { completed: [], failed: {} };
  }
}

export function saveProgress(progress: PortraitProgress): void {
  fs.mkdirSync(path.dirname(progressPath), { recursive: true });
  fs.writeFileSync(progressPath, JSON.stringify(progress, null, 2));
}

function fileMd5(filePath: string): string {
  return crypto.createHash("md5").update(fs.readFileSync(filePath)).digest("hex");
}

let cachedMysteryCandidates: PortraitCandidate[] | null = null;

export function invalidateMysteryCandidateCache(): void {
  cachedMysteryCandidates = null;
}

export async function listMysteryCandidates(force = false): Promise<PortraitCandidate[]> {
  if (!force && cachedMysteryCandidates) return cachedMysteryCandidates;
  const { loadRecipes, collectionBasePrompt } = await import("./collection-recipes-lib.mjs");
  const { recipeIdToCharacterId } = await import("./gacha-catalog-lib.mjs");
  const { isMysteryPlaceholderPortrait } = await import("../src/lib/gacha/mystery-portrait.ts");

  const recipes = loadRecipes();
  const completedSet = new Set(loadProgress().completed);
  const candidates: PortraitCandidate[] = [];

  for (const category of recipes.categories ?? []) {
    const tierOne = (category.collectionTiers ?? []).find((t: { tier: number }) => t.tier === 1);
    for (const edit of tierOne?.styleEdits ?? []) {
      if (!edit.recipe) continue;
      const characterId = recipeIdToCharacterId(edit.id);
      if (completedSet.has(characterId)) continue;
      const portraitPath = path.join(mediaDir, `${characterId}.png`);
      if (!fs.existsSync(portraitPath)) continue;
      if (!isMysteryPlaceholderPortrait(portraitPath)) continue;
      candidates.push({
        characterId,
        recipeId: edit.id,
        prompt: collectionBasePrompt(edit.id, edit.recipe),
        category: category.id,
      });
    }
  }

  candidates.sort((a, b) => a.characterId.localeCompare(b.characterId));
  cachedMysteryCandidates = candidates;
  return candidates;
}

export function claimCharacter(characterId: string): boolean {
  fs.mkdirSync(claimsDir, { recursive: true });
  try {
    fs.mkdirSync(path.join(claimsDir, characterId));
    return true;
  } catch {
    return false;
  }
}

export function releaseClaim(characterId: string): void {
  fs.rmSync(path.join(claimsDir, characterId), { recursive: true, force: true });
}

let pickChain = Promise.resolve();

export async function lockedNextAdminModelPick(
  category?: string,
): Promise<import("../src/lib/generation/admin-generation.ts").AdminModelPick> {
  const { nextAdminModelPick } = await import("../src/lib/generation/admin-generation.ts");
  let release!: () => void;
  const gate = new Promise<void>((r) => {
    release = r;
  });
  const prev = pickChain;
  pickChain = gate;
  await prev;
  try {
    return nextAdminModelPick({ category });
  } finally {
    release();
  }
}

let progressChain = Promise.resolve();

export async function lockedUpdateProgress(
  fn: (progress: PortraitProgress) => void,
): Promise<void> {
  let release!: () => void;
  const gate = new Promise<void>((r) => {
    release = r;
  });
  const prev = progressChain;
  progressChain = gate;
  await prev;
  try {
    const progress = loadProgress();
    fn(progress);
    saveProgress(progress);
  } finally {
    release();
  }
}

export async function generatePortraitForCandidate(
  target: PortraitCandidate,
  options: { log?: boolean } = {},
): Promise<PortraitRunResult> {
  const log = options.log ?? true;
  const {
    adminGenerationConfigured,
    generateAdminImage,
    downloadImageBytes,
    buildPickForModel,
    ADMIN_FAST_FALLBACK_MODEL,
  } = await import("../src/lib/generation/admin-generation.ts");

  if (!adminGenerationConfigured()) {
    return { ok: false, error: "ADMIN_GENERATION_KEY is not configured", remaining: 0 };
  }

  const candidates = await listMysteryCandidates();
  const remaining = candidates.length;

  if (log) {
    console.log("Collection primary portrait (one character)");
    console.log("  character:", target.characterId);
    console.log("  category:", target.category);
    console.log("  recipe:", target.recipeId);
  }

  let pick = await lockedNextAdminModelPick(target.category);
  if (log) {
    console.log("  model:", pick.modelId, "(admin API, combo queue)");
    if (pick.steps) console.log("  steps:", pick.steps, "cfg:", pick.cfg, "scheduler:", pick.scheduler);
  }

  const started = Date.now();
  const idempotencyKey = `portrait_${target.characterId}`;

  async function tryGenerate(modelPick: typeof pick) {
    return generateAdminImage({
      prompt: target.prompt,
      modelId: modelPick.modelId,
      aspectRatio: "1:1",
      steps: modelPick.steps,
      cfg: modelPick.cfg,
      scheduler: modelPick.scheduler,
      seed: modelPick.seed,
      promptPrefix: modelPick.promptPrefix,
      promptSuffix: modelPick.promptSuffix,
      negativePrompt: modelPick.negativePrompt,
      idempotencyKey,
    });
  }

  async function tryGenerateWithRetry(modelPick: typeof pick) {
    let result = await tryGenerate(modelPick);
    let attempts = 0;
    while (!result.ok && /rate_limited/i.test(result.error) && attempts < 200) {
      attempts += 1;
      await new Promise((r) => setTimeout(r, 200));
      result = await tryGenerate(modelPick);
    }
    return result;
  }

  let gen = await tryGenerateWithRetry(pick);
  if (!gen.ok && pick.modelId !== ADMIN_FAST_FALLBACK_MODEL) {
    if (log) console.log("  retry:", ADMIN_FAST_FALLBACK_MODEL, "(fast fallback)");
    pick = buildPickForModel(ADMIN_FAST_FALLBACK_MODEL);
    pick.seed = Math.floor(Math.random() * 2_147_483_647);
    gen = await tryGenerateWithRetry(pick);
  }

  if (!gen.ok) {
    await lockedUpdateProgress((progress) => {
      progress.failed[target.characterId] = gen.error;
    });
    return { ok: false, characterId: target.characterId, error: gen.error, remaining };
  }

  const downloaded = await downloadImageBytes(gen.imageUrl);
  if (!downloaded.ok) {
    await lockedUpdateProgress((progress) => {
      progress.failed[target.characterId] = downloaded.error;
    });
    return { ok: false, characterId: target.characterId, error: downloaded.error, remaining };
  }

  const outPath = path.join(mediaDir, `${target.characterId}.png`);
  const backupPath = `${outPath}.mystery-backup`;
  if (!fs.existsSync(backupPath)) {
    fs.copyFileSync(outPath, backupPath);
  }
  fs.writeFileSync(outPath, downloaded.body);

  invalidateMysteryCandidateCache();

  const elapsedSec = (Date.now() - started) / 1000;
  await lockedUpdateProgress((progress) => {
    progress.completed.push(target.characterId);
    delete progress.failed[target.characterId];
  });

  if (log) {
    console.log("");
    console.log(`SUCCESS in ${elapsedSec.toFixed(1)}s`);
    console.log("  saved:", outPath);
    console.log("  md5:", fileMd5(outPath));
    console.log("  remaining:", remaining - 1);
  }

  return {
    ok: true,
    characterId: target.characterId,
    elapsedSec,
    modelId: pick.modelId,
    remaining: remaining - 1,
  };
}

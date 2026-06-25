import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

export const root = path.resolve(import.meta.dirname, "..");
export const mediaDir = path.join(root, "collection/gacha/media");
export const basesDir = path.join(root, "collection/gacha/bases");
export const progressPath = path.join(root, ".tmp/gacha/portrait-generation-progress.json");
export const claimsDir = path.join(root, ".tmp/gacha/portrait-claims");

export type PortraitCandidate = {
  characterId: string;
  recipeId: string;
  basePrompt: string;
  editPrompt: string;
  baseSeed: number;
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
  const {
    loadRecipes,
    buildGachaArchetypeBasePrompt,
    buildGachaRecipeEditPrompt,
  } = await import("./collection-recipes-lib.mjs");
  const { gachaBaseSeedForId } = await import("./pfp-prompt-shared.mjs");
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
        basePrompt: buildGachaArchetypeBasePrompt({
          categoryId: category.id,
          recipeId: edit.id,
        }),
        editPrompt: buildGachaRecipeEditPrompt({
          recipeId: edit.id,
          recipe: edit.recipe,
          categoryId: category.id,
          variation: "base",
          seed: edit.id,
        }),
        baseSeed: gachaBaseSeedForId(characterId),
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
    downloadImageBytes,
    ADMIN_FAST_FALLBACK_MODEL,
  } = await import("../src/lib/generation/admin-generation.ts");
  const { executeValidatedImageEdit, executeCollectionBaseRender } = await import(
    "../src/lib/generation/script-gateway.ts",
  );
  const {
    buildGachaBaseNegativePrompt,
    COLLECTION_BASE_MODEL,
    COLLECTION_EDIT_MODEL,
    COLLECTION_PROMPT_REVISION,
    collectionBaseGenerationParams,
  } = await import("./pfp-prompt-shared.mjs");

  if (!adminGenerationConfigured()) {
    return { ok: false, error: "ADMIN_GENERATION_KEY is not configured", remaining: 0 };
  }

  const openRouterKey = process.env.OPENROUTER_API_KEY?.trim();
  const openRouterMock = process.env.OPENROUTER_MOCK === "1";
  if (!openRouterKey && !openRouterMock) {
    return { ok: false, error: "OPENROUTER_API_KEY is required for recipe edit stage", remaining: 0 };
  }

  const candidates = await listMysteryCandidates();
  const remaining = candidates.length;

  if (log) {
    console.log("Collection primary portrait (base-edit pipeline)");
    console.log("  character:", target.characterId);
    console.log("  category:", target.category);
    console.log("  recipe:", target.recipeId);
  }

  const started = Date.now();
  const basePath = path.join(basesDir, `${target.characterId}.webp`);
  let baseReferenceUrl: string | null = null;

  function localImageDataUrl(filePath: string): string {
    const body = fs.readFileSync(filePath);
    const ext = path.extname(filePath).toLowerCase();
    const mime = ext === ".png" ? "image/png" : "image/webp";
    return `data:${mime};base64,${body.toString("base64")}`;
  }

  if (fs.existsSync(basePath)) {
    if (log) console.log("  base: reuse cached", basePath);
    baseReferenceUrl = localImageDataUrl(basePath);
  } else {
    const baseModel = COLLECTION_BASE_MODEL;
    if (log) console.log("  base:", baseModel, "(seed", target.baseSeed, ")");

    async function tryBaseGenerate(modelId: string) {
      return executeCollectionBaseRender({
        prompt: target.basePrompt,
        negativePrompt: buildGachaBaseNegativePrompt(),
        modelId,
        aspectRatio: "1:1",
        seed: target.baseSeed,
        idempotencyKey: `gacha_portrait_${target.characterId}_base_${COLLECTION_PROMPT_REVISION}_s${target.baseSeed}`,
        category: target.category,
        ...collectionBaseGenerationParams(modelId),
      });
    }

    async function tryBaseWithRetry(modelId: string) {
      let result = await tryBaseGenerate(modelId);
      let attempts = 0;
      while (!result.ok && /rate_limited/i.test(result.error) && attempts < 200) {
        attempts += 1;
        await new Promise((r) => setTimeout(r, 200));
        result = await tryBaseGenerate(modelId);
      }
      return result;
    }

    let baseGen = await tryBaseWithRetry(baseModel);
    if (!baseGen.ok && baseModel !== ADMIN_FAST_FALLBACK_MODEL) {
      if (log) console.log("  base retry:", ADMIN_FAST_FALLBACK_MODEL);
      baseGen = await tryBaseWithRetry(ADMIN_FAST_FALLBACK_MODEL);
    }

    if (!baseGen.ok) {
      await lockedUpdateProgress((progress) => {
        progress.failed[target.characterId] = `base:${baseGen.error}`;
      });
      return { ok: false, characterId: target.characterId, error: baseGen.error, remaining };
    }

    const baseDownload = await downloadImageBytes(baseGen.imageUrl);
    if (!baseDownload.ok) {
      await lockedUpdateProgress((progress) => {
        progress.failed[target.characterId] = `base_download:${baseDownload.error}`;
      });
      return {
        ok: false,
        characterId: target.characterId,
        error: baseDownload.error,
        remaining,
      };
    }

    fs.mkdirSync(basesDir, { recursive: true });
    fs.writeFileSync(basePath, baseDownload.body);
    baseReferenceUrl = baseGen.imageUrl;
    if (log) console.log("  base OK →", basePath);
  }

  if (log) console.log("  edit:", COLLECTION_EDIT_MODEL);
  const editResult = await executeValidatedImageEdit({
    prompt: target.editPrompt,
    model: COLLECTION_EDIT_MODEL,
    referenceImage: baseReferenceUrl ?? localImageDataUrl(basePath),
    generationMode: "image_to_image",
  });

  if (!editResult.ok) {
    await lockedUpdateProgress((progress) => {
      progress.failed[target.characterId] = `edit:${editResult.error}`;
    });
    return { ok: false, characterId: target.characterId, error: editResult.error, remaining };
  }

  const downloaded = await downloadImageBytes(editResult.imageUrl);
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
    modelId: COLLECTION_BASE_MODEL,
    remaining: remaining - 1,
  };
}

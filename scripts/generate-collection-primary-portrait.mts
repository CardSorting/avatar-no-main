/**
 * Generate one collection tier-1 primary portrait via the Admin Generation API.
 * Cycles DreamBees models for style variety (see ADMIN_GENERATION_API.md).
 *
 * Processes a single character per invocation to avoid API/memory spikes.
 * Re-run (or use --next-missing) for the next character needing art.
 *
 * Run:
 *   npx tsx scripts/generate-collection-primary-portrait.mts --next-missing
 *   CHARACTER_ID=moon_priestess npx tsx scripts/generate-collection-primary-portrait.mts
 *   npx tsx scripts/generate-collection-primary-portrait.mts --next-missing --dry-run
 */
import crypto from "node:crypto";
import fs from "node:fs";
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

const args = new Set(process.argv.slice(2));
const dryRun = args.has("--dry-run");
const nextMissing = args.has("--next-missing");
const characterIdArg = process.env.CHARACTER_ID?.trim();

const mediaDir = path.join(root, "collection/gacha/media");
const progressPath = path.join(root, ".tmp/gacha/portrait-generation-progress.json");

function fileMd5(filePath: string): string {
  return crypto.createHash("md5").update(fs.readFileSync(filePath)).digest("hex");
}

function loadProgress(): { completed: string[]; failed: Record<string, string> } {
  if (!fs.existsSync(progressPath)) return { completed: [], failed: {} };
  try {
    const json = JSON.parse(fs.readFileSync(progressPath, "utf8")) as {
      completed?: string[];
      failed?: Record<string, string>;
    };
    return { completed: json.completed ?? [], failed: json.failed ?? {} };
  } catch {
    return { completed: [], failed: {} };
  }
}

function saveProgress(progress: { completed: string[]; failed: Record<string, string> }): void {
  fs.mkdirSync(path.dirname(progressPath), { recursive: true });
  fs.writeFileSync(progressPath, JSON.stringify(progress, null, 2));
}

async function main(): Promise<void> {
  const { loadRecipes, collectionBasePrompt } = await import("./collection-recipes-lib.mjs");
  const { recipeIdToCharacterId } = await import("./gacha-catalog-lib.mjs");
  const { isMysteryPlaceholderPortrait } = await import("../src/lib/gacha/mystery-portrait.ts");
  const {
    adminGenerationConfigured,
    generateAdminImage,
    downloadImageBytes,
    nextAdminModel,
  } = await import("../src/lib/generation/admin-generation.ts");

  const recipes = loadRecipes();

  type Candidate = { characterId: string; recipeId: string; prompt: string; category: string };
  const candidates: Candidate[] = [];

  for (const category of recipes.categories ?? []) {
    const tierOne = (category.collectionTiers ?? []).find((t: { tier: number }) => t.tier === 1);
    for (const edit of tierOne?.styleEdits ?? []) {
      if (!edit.recipe) continue;
      const characterId = recipeIdToCharacterId(edit.id);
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

  const progress = loadProgress();
  const completedSet = new Set(progress.completed);

  let target: Candidate | undefined;
  if (characterIdArg) {
    target = candidates.find((c) => c.characterId === characterIdArg);
    if (!target) {
      const portraitPath = path.join(mediaDir, `${characterIdArg}.png`);
      if (!fs.existsSync(portraitPath)) {
        console.error(`No portrait file for ${characterIdArg}`);
        process.exit(1);
      }
      if (!isMysteryPlaceholderPortrait(portraitPath)) {
        console.error(`${characterIdArg} already has custom portrait art (not a mystery placeholder).`);
        process.exit(1);
      }
      console.error(`${characterIdArg} is a mystery placeholder but not found in collection recipes tier-1.`);
      process.exit(1);
    }
  } else if (nextMissing) {
    target = candidates[0];
  } else {
    console.error("Pass CHARACTER_ID=... or --next-missing");
    console.error(`Mystery placeholders remaining: ${candidates.length}`);
    process.exit(1);
  }

  if (!target) {
    console.log("No mystery placeholder portraits left to generate.");
    process.exit(0);
  }

  console.log("Collection primary portrait (one character)");
  console.log("  character:", target.characterId);
  console.log("  category:", target.category);
  console.log("  recipe:", target.recipeId);
  const modelId = nextAdminModel();
  console.log("  model:", modelId, "(admin API, cycled)");
  console.log("  prompt:", target.prompt.slice(0, 120) + (target.prompt.length > 120 ? "…" : ""));

  if (dryRun) {
    console.log("\nDry run — no API call.");
    process.exit(0);
  }

  if (!adminGenerationConfigured()) {
    console.error("ADMIN_GENERATION_KEY required (see ADMIN_GENERATION_API.md).");
    process.exit(1);
  }

  const started = Date.now();
  const gen = await generateAdminImage({
    prompt: target.prompt,
    modelId,
    aspectRatio: "1:1",
    idempotencyKey: `portrait_${target.characterId}`,
  });

  if (!gen.ok) {
    progress.failed[target.characterId] = gen.error;
    saveProgress(progress);
    console.error("Generation failed:", gen.error);
    process.exit(1);
  }

  const downloaded = await downloadImageBytes(gen.imageUrl);
  if (!downloaded.ok) {
    progress.failed[target.characterId] = downloaded.error;
    saveProgress(progress);
    console.error("Failed to download generated image:", downloaded.error);
    process.exit(1);
  }
  const body = downloaded.body;

  const outPath = path.join(mediaDir, `${target.characterId}.png`);
  const backupPath = `${outPath}.mystery-backup`;
  if (!fs.existsSync(backupPath)) {
    fs.copyFileSync(outPath, backupPath);
  }
  fs.writeFileSync(outPath, body);

  const elapsed = ((Date.now() - started) / 1000).toFixed(1);
  progress.completed.push(target.characterId);
  delete progress.failed[target.characterId];
  saveProgress(progress);

  console.log("");
  console.log(`SUCCESS in ${elapsed}s`);
  console.log("  saved:", outPath);
  console.log("  md5:", fileMd5(outPath));
  console.log("  remaining:", candidates.length - 1);
  console.log("\nNext: npx tsx scripts/generate-collection-primary-portrait.mts --next-missing");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

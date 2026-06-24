/**
 * Generate one collection tier-1 primary portrait via base-edit pipeline:
 *   1. Admin API (anima) — archetype-neutral base PFP
 *   2. Gemini edit (OpenRouter) — apply recipe costume, accessories, VFX, background
 */
import {
  generatePortraitForCandidate,
  listMysteryCandidates,
  loadEnv,
  mediaDir,
  root,
} from "./portrait-generation-lib.mts";
import fs from "node:fs";
import path from "node:path";

loadEnv();

const args = new Set(process.argv.slice(2));
const dryRun = args.has("--dry-run");
const nextMissing = args.has("--next-missing");
const characterIdArg = process.env.CHARACTER_ID?.trim();

async function main(): Promise<void> {
  const { isMysteryPlaceholderPortrait } = await import("../src/lib/gacha/mystery-portrait.ts");
  const { adminGenerationConfigured } = await import("../src/lib/generation/admin-generation.ts");

  const candidates = await listMysteryCandidates();

  let target = characterIdArg
    ? candidates.find((c) => c.characterId === characterIdArg)
    : nextMissing
      ? candidates[0]
      : undefined;

  if (characterIdArg && !target) {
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

  if (!characterIdArg && !nextMissing) {
    console.error("Pass CHARACTER_ID=... or --next-missing");
    console.error(`Mystery placeholders remaining: ${candidates.length}`);
    process.exit(1);
  }

  if (!target) {
    console.log("No mystery placeholder portraits left to generate.");
    process.exit(0);
  }

  if (dryRun) {
    console.log("Collection primary portrait (one character)");
    console.log("  character:", target.characterId);
    console.log("  category:", target.category);
    console.log("  remaining:", candidates.length);
    console.log("\nDry run — no API call.");
    process.exit(0);
  }

  if (!adminGenerationConfigured()) {
    console.error("ADMIN_GENERATION_KEY required (see ADMIN_GENERATION_API.md).");
    process.exit(1);
  }

  const result = await generatePortraitForCandidate(target, { log: true });
  if (!result.ok) {
    console.error("Generation failed:", result.error);
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

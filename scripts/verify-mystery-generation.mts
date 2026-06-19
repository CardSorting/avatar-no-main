/**
 * Verifies mystery catalog portraits never feed the "?" PNG into OpenRouter img2img.
 *
 * Run: npx tsx scripts/verify-mystery-generation.mts
 */
import { findCharacter } from "../src/lib/gacha/catalog.ts";
import {
  generationBaseDataUrl,
  isMysteryPlaceholderPortrait,
  resolveGenerationReferenceImage,
} from "../src/lib/gacha/mystery-portrait.ts";
import { recipeToPrompt, recipeToPromptForMysteryCharacter, variationRecipe } from "../src/lib/gacha/recipes.ts";

function assert(cond: boolean, msg: string) {
  if (!cond) {
    console.error("FAIL:", msg);
    process.exit(1);
  }
  console.log("ok  -", msg);
}

const moon = findCharacter("moon_priestess");
assert(Boolean(moon), "moon_priestess exists in catalog");
if (!moon) process.exit(1);

assert(isMysteryPlaceholderPortrait(moon.imagePath), "moon_priestess is a mystery placeholder");

const resolved = resolveGenerationReferenceImage(moon.imagePath);
assert(Boolean(resolved), "mystery portrait resolves to generation-base reference");
assert(resolved!.startsWith("data:image/png;base64,"), "reference is PNG data URL");

const base = generationBaseDataUrl();
assert(Boolean(base), "generation-base asset exists");
assert(resolved === base, "mystery reference uses generation-base, not catalog ? portrait");

const variation = moon.variations[0];
const recipe = variationRecipe(variation);
const prompt = recipeToPromptForMysteryCharacter(variation.name, recipe, moon.name);
assert(!prompt.includes("Transform this portrait"), "mystery prompt is text-to-image, not style-edit");
assert(prompt.includes(moon.name), "mystery prompt names the character");

const custom = findCharacter("arcane_scholar");
if (custom && !isMysteryPlaceholderPortrait(custom.imagePath)) {
  const customRef = resolveGenerationReferenceImage(custom.imagePath);
  assert(Boolean(customRef), "custom portrait resolves to reference bytes");
  assert(customRef !== base, "custom portrait does not use generation-base");
  const customPrompt = recipeToPrompt(variation.name, recipe, custom.name);
  assert(customPrompt.includes("Transform this portrait"), "custom portrait uses style-edit prompt");
}

console.log("\nALL MYSTERY GENERATION CHECKS PASSED");

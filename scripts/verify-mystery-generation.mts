/**
 * Verifies mystery catalog portraits use text-to-image only (no reference / img2img).
 *
 * Run: npx tsx scripts/verify-mystery-generation.mts
 */
import { findCharacter, loadIndex, portraitAvailable } from "../src/lib/gacha/catalog.ts";
import {
  isMysteryPlaceholderPortrait,
  resolveGenerationReferenceImage,
} from "../src/lib/gacha/mystery-portrait.ts";
import { resolvePullGenerationSpec, validateGenerationSpec, coerceJobGenerationFields } from "../src/lib/gacha/generation-spec.ts";
import { isPathContainedIn, GACHA_MEDIA_DIR, GENERATION_BASE_PATH, resolveManifestImagePath } from "../src/lib/gacha/paths.ts";
import { recipeToPrompt, variationRecipe } from "../src/lib/gacha/recipes.ts";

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

assert(!portraitAvailable(moon), "moon_priestess needs the shared UI placeholder");
assert(resolveGenerationReferenceImage(GENERATION_BASE_PATH) === null, "shared UI placeholder sends no reference image");
assert(isPathContainedIn(GACHA_MEDIA_DIR, moon.imagePath), "moon portrait path is contained in media root");

const escaped = resolveManifestImagePath(GACHA_MEDIA_DIR, "../../../etc/passwd");
assert(escaped === null, "manifest path traversal is rejected");

const nestedEscape = resolveManifestImagePath(GACHA_MEDIA_DIR, "placeholders/../../etc/passwd");
assert(nestedEscape === null, "nested manifest path traversal is rejected");

const variation = moon.variations[0];
const spec = resolvePullGenerationSpec(moon, variation);
assert(!("error" in spec), "moon_priestess resolves a generation spec");
if ("error" in spec) process.exit(1);

assert(spec.mode === "text_to_image", "placeholder pull mode is text_to_image");
assert(spec.referenceImage === null, "placeholder pull has null referenceImage");
assert(spec.portraitKind === "missing", "missing portrait kind tagged");
assert(!spec.prompt.includes("Transform this portrait"), "placeholder recipe prompt is text-to-image");
assert(spec.prompt.includes(moon.name), "placeholder recipe prompt names the character");
assert(validateGenerationSpec(spec) === null, "placeholder spec passes dispatch validation");
assert(coerceJobGenerationFields(spec).generationMode === "text_to_image", "coerced job mode is text_to_image");
assert(coerceJobGenerationFields(spec).referenceImage === null, "coerced job strips reference");

const invalidFallbackSpecs: string[] = [];
let fallbackCollections = 0;
for (const character of loadIndex().characters) {
  if (portraitAvailable(character)) continue;
  const firstVariation = character.variations[0];
  if (!firstVariation) {
    invalidFallbackSpecs.push(`${character.id}: no variation`);
    continue;
  }
  fallbackCollections += 1;
  const fallbackSpec = resolvePullGenerationSpec(character, firstVariation);
  if (
    "error" in fallbackSpec ||
    fallbackSpec.mode !== "text_to_image" ||
    fallbackSpec.referenceImage !== null
  ) {
    invalidFallbackSpecs.push(character.id);
  }
}
assert(fallbackCollections > 0, "catalog contains collections using the shared placeholder");
assert(invalidFallbackSpecs.length === 0, `all ${fallbackCollections} fallback collections generate without placeholder reference art`);

const custom = findCharacter("arcane_scholar");
if (custom && portraitAvailable(custom) && !isMysteryPlaceholderPortrait(custom.imagePath)) {
  const customSpec = resolvePullGenerationSpec(custom, variation);
  assert(!("error" in customSpec), "custom character resolves a generation spec");
  if (!("error" in customSpec)) {
    assert(customSpec.mode === "image_to_image", "custom pull mode is image_to_image");
    assert(Boolean(customSpec.referenceImage), "custom pull has reference bytes");
    assert(customSpec.prompt.includes("Transform this portrait"), "custom portrait uses style-edit prompt");
    assert(validateGenerationSpec(customSpec) === null, "custom spec passes dispatch validation");
  }
}

console.log("\nALL MYSTERY GENERATION CHECKS PASSED");

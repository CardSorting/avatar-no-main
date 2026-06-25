/**
 * Verifies mystery catalog portraits use text-to-image only (no reference / img2img).
 *
 * Run: npx tsx scripts/verify-mystery-generation.mts
 */
import { findCharacter } from "../src/lib/gacha/catalog.ts";
import {
  isMysteryPlaceholderPortrait,
  resolveGenerationReferenceImage,
} from "../src/lib/gacha/mystery-portrait.ts";
import { resolvePullGenerationSpec, validateGenerationSpec, coerceJobGenerationFields } from "../src/lib/gacha/generation-spec.ts";
import { isPathContainedIn, GACHA_MEDIA_DIR, resolveManifestImagePath } from "../src/lib/gacha/paths.ts";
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

assert(isMysteryPlaceholderPortrait(moon.imagePath), "moon_priestess is a mystery placeholder");
assert(resolveGenerationReferenceImage(moon.imagePath) === null, "mystery portrait sends no reference image");
assert(isPathContainedIn(GACHA_MEDIA_DIR, moon.imagePath), "moon portrait path is contained in media root");

const escaped = resolveManifestImagePath(GACHA_MEDIA_DIR, "../../../etc/passwd");
assert(escaped === null, "manifest path traversal is rejected");

const nestedEscape = resolveManifestImagePath(GACHA_MEDIA_DIR, "placeholders/../../etc/passwd");
assert(nestedEscape === null, "nested manifest path traversal is rejected");

const variation = moon.variations[0];
const spec = resolvePullGenerationSpec(moon, variation);
assert(!("error" in spec), "moon_priestess resolves a generation spec");
if ("error" in spec) process.exit(1);

assert(spec.mode === "text_to_image", "mystery pull mode is text_to_image");
assert(spec.referenceImage === null, "mystery pull has null referenceImage");
assert(spec.portraitKind === "mystery", "mystery portrait kind tagged");
assert(!spec.prompt.includes("Transform this portrait"), "mystery prompt is text-to-image");
assert(spec.prompt.includes(moon.name), "mystery prompt names the character");
assert(validateGenerationSpec(spec) === null, "mystery spec passes dispatch validation");
assert(coerceJobGenerationFields(spec).generationMode === "text_to_image", "coerced job mode is text_to_image");
assert(coerceJobGenerationFields(spec).referenceImage === null, "coerced job strips reference");

const custom = findCharacter("arcane_scholar");
if (custom && !isMysteryPlaceholderPortrait(custom.imagePath)) {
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

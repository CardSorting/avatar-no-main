import type { Variation, VariationRecipe } from "../types";

/**
 * Turns structured style recipes into generation prompts.
 * Port of legacy Elixir collection_recipes.ex.
 *
 * Forge pulls use recipeToPrompt to build a style-edit instruction over the
 * character's reference portrait (preserving identity), exactly as
 * Gacha.job_spec/2 did via CollectionRecipes.recipe_to_prompt/3.
 */

const DROP_KEYS = new Set([
  "gachaTier",
  "collectionTier",
  "collectionCategory",
  "collectionRecipeId",
]);

const SECTION_KEYS: Array<[string, string]> = [
  ["Background", "background"],
  ["Costume", "costume_visible_region_only"],
  ["Accessories", "accessories"],
  ["VFX", "vfx_sfx"],
  ["Additional elements", "additional_elements"],
  ["Facial expression", "facial_expression"],
];

export function humanizeRecipeId(recipeId: string): string {
  return recipeId
    .replace(/^pfp_/, "")
    .split("_")
    .map((w) => (w.length ? w[0].toUpperCase() + w.slice(1) : w))
    .join(" ");
}

/** Resolves the recipe map for a gacha variation (CollectionRecipes.variation_recipe/1). */
export function variationRecipe(variation: Variation | undefined): VariationRecipe {
  return variation?.recipe ?? {};
}

function naturalSentence(label: string, text: string): string {
  const trimmed = text.trim();
  if (!trimmed) return "";
  const key = label.toLowerCase();
  let sentenceStr = trimmed;
  if (key === "background") {
    sentenceStr = sentenceStr.toLowerCase().startsWith("background") ? sentenceStr : `Background featuring ${sentenceStr}`;
  } else if (key === "costume") {
    sentenceStr = sentenceStr.toLowerCase().startsWith("wearing") ? sentenceStr : `Wearing costume: ${sentenceStr}`;
  } else if (key === "accessories") {
    sentenceStr = sentenceStr.toLowerCase().startsWith("accessories") ? sentenceStr : `Accessories include ${sentenceStr}`;
  } else if (key === "vfx") {
    sentenceStr = sentenceStr.toLowerCase().startsWith("visual") || sentenceStr.toLowerCase().startsWith("vfx") ? sentenceStr : `Visual effects: ${sentenceStr}`;
  } else if (key === "facial expression") {
    sentenceStr = sentenceStr.toLowerCase().startsWith("facial") ? sentenceStr : `Facial expression showing ${sentenceStr}`;
  } else if (key === "additional elements") {
    sentenceStr = sentenceStr.toLowerCase().startsWith("additional") ? sentenceStr : `Additional elements include ${sentenceStr}`;
  }
  return sentenceStr.endsWith(".") ? sentenceStr : `${sentenceStr}.`;
}

function sectionText(label: string, value: unknown): string | null {
  if (value == null) return null;
  if (typeof value === "object") {
    const obj = value as Record<string, unknown>;
    if (typeof obj.description === "string") return naturalSentence(label, obj.description);
    const parts: string[] = [];
    for (const v of Object.values(obj)) {
      if (v && typeof v === "object" && typeof (v as Record<string, unknown>).description === "string") {
        parts.push((v as Record<string, unknown>).description as string);
      } else if (typeof v === "string") {
        parts.push(v);
      }
    }
    return parts.length ? naturalSentence(label, parts.join(", ")) : null;
  }
  if (typeof value === "string") return naturalSentence(label, value);
  return null;
}

function recipeSections(recipe: Record<string, unknown>): string[] {
  const out: string[] = [];
  for (const [label, key] of SECTION_KEYS) {
    const text = sectionText(label, recipe[key]);
    if (text) out.push(text);
  }
  return out;
}

function cleaned(recipe: VariationRecipe): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(recipe)) {
    if (!DROP_KEYS.has(k)) out[k] = v;
  }
  return out;
}

/**
 * Builds a text-to-image prompt for characters without a custom reference portrait.
 * Uses archetype-neutral base (stage 1) — recipe costume applies after portrait generation.
 */
export function recipeToPromptForMysteryCharacter(
  styleName: string,
  recipe: VariationRecipe,
  characterName: string,
): string {
  return [
    `A close-up head-and-shoulders portrait of ${characterName}, rendered as the ${styleName} gacha collectible variant.`,
    "Living anime character portrait with clear feature rendering.",
    ...recipeSections(cleaned(recipe)),
    "Square 1:1 solo avatar portrait, masterpiece, best quality, highly detailed.",
  ].join(" ");
}

/**
 * Builds a style-edit prompt for a character reference image
 * (CollectionRecipes.recipe_to_prompt/3). styleName is the human-facing
 * variation title shown in the UI.
 */
export function recipeToPrompt(
  styleName: string,
  recipe: VariationRecipe,
  characterName = "the character",
): string {
  const parts = [
    `Transform this portrait into ${styleName} gacha collectible PFP style.`,
    `Preserve ${characterName}'s exact face, bone structure, hairstyle, eye color, and pose from the reference image.`,
    "Edit scope: apply recipe costume, accessories, VFX, and background only — do not replace or genericize the character.",
    ...recipeSections(cleaned(recipe)),
  ];
  return parts.join(" ");
}

/** Archetype-neutral base prompt (stage 1). Recipe overlay is applied in a separate edit pass. */
export function collectionBasePrompt(recipeId: string, _recipe?: VariationRecipe): string {
  const subject = humanizeRecipeId(recipeId).toLowerCase();
  return [
    `A close-up head-and-shoulders portrait of an original anime fantasy character embodying ${subject} archetype energy — neutral before costume overlay.`,
    "Living anime character portrait — not a figurine or statue.",
    "Simple casual neckline clothing only.",
    "Smooth soft gradient background.",
    "Square 1:1 solo avatar portrait, masterpiece, best quality, highly detailed.",
  ].join(" ");
}

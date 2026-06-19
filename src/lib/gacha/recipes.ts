import type { Variation, VariationRecipe } from "../types";

/**
 * Turns structured style recipes into generation prompts.
 * Port of legacy Elixir collection_recipes.ex.
 *
 * Forge pulls use recipeToPrompt to build a style-edit instruction over the
 * character's reference portrait (preserving identity), exactly as
 * Gacha.job_spec/2 did via CollectionRecipes.recipe_to_prompt/3.
 */

const COLLECTION_BASE_PREFIX = "A close-up portrait of a";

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

function sectionText(label: string, value: unknown): string | null {
  if (value == null) return null;
  if (typeof value === "object") {
    const obj = value as Record<string, unknown>;
    if (typeof obj.description === "string") return `${label}: ${obj.description}`;
    const parts: string[] = [];
    for (const v of Object.values(obj)) {
      if (v && typeof v === "object" && typeof (v as Record<string, unknown>).description === "string") {
        parts.push((v as Record<string, unknown>).description as string);
      } else if (typeof v === "string") {
        parts.push(v);
      }
    }
    return parts.length ? `${label}: ${parts.join(", ")}` : null;
  }
  if (typeof value === "string") return `${label}: ${value}`;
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
 * Used when the catalog still shows a mystery "?" silhouette.
 */
export function recipeToPromptForMysteryCharacter(
  styleName: string,
  recipe: VariationRecipe,
  characterName: string,
): string {
  const parts = [
    `${COLLECTION_BASE_PREFIX} ${characterName} in the ${styleName} look.`,
    ...recipeSections(cleaned(recipe)),
  ];
  return parts.join(" ");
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
    `Transform this portrait of ${characterName} into the ${styleName} look.`,
    "Preserve face identity, bone structure, and pose from the reference image.",
    ...recipeSections(cleaned(recipe)),
  ];
  return parts.join(" ");
}

/** Builds a tier-1 text-to-image base prompt (CollectionRecipes.collection_base_prompt/2). */
export function collectionBasePrompt(recipeId: string, recipe: VariationRecipe): string {
  const subject = humanizeRecipeId(recipeId).toLowerCase();
  const sections = recipeSections(cleaned(recipe));
  return [`${COLLECTION_BASE_PREFIX} ${subject}.`, ...sections].join(" ");
}

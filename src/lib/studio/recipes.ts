import { recipeToPrompt } from "../gacha/recipes";
import type { VariationRecipe } from "../types";
import { findPreset, ART_STYLES, COMPOSITIONS, BACKGROUNDS, EXPRESSIONS } from "./presets";
import type { StudioCustomization } from "./types";

/** Builds a structured VariationRecipe from user customization choices. */
export function customizationToRecipe(custom: StudioCustomization): VariationRecipe {
  const art = findPreset(ART_STYLES, custom.artStyleId);
  const comp = findPreset(COMPOSITIONS, custom.compositionId);
  const bg = findPreset(BACKGROUNDS, custom.backgroundId);
  const expr = findPreset(EXPRESSIONS, custom.expressionId);

  const recipe: VariationRecipe = {
    variantKind: "creator_studio",
    collectionTier: 1,
    background: { description: bg?.recipeHint ?? "soft gradient background" },
    costume_visible_region_only: {
      description: art?.recipeHint ?? "anime portrait styling",
    },
    facial_expression: { description: expr?.recipeHint ?? "confident expression" },
    additional_elements: {
      description: comp?.recipeHint ?? "headshot composition",
    },
  };

  if (custom.accentColor) {
    recipe.accessories = {
      primary: { description: `accent color ${custom.accentColor}` },
    };
  }

  return recipe;
}

export function recipeStyleName(custom: StudioCustomization): string {
  const art = findPreset(ART_STYLES, custom.artStyleId);
  return art?.label ?? "Custom";
}

export function recipeToGenerationPrompt(custom: StudioCustomization): string {
  const recipe = customizationToRecipe(custom);
  return recipeToPrompt(recipeStyleName(custom), recipe, "the subject");
}

export function recipeSectionLines(recipe: VariationRecipe): string[] {
  const lines: string[] = [];
  const bg = recipe.background as { description?: string } | undefined;
  if (bg?.description) lines.push(`Background: ${bg.description}`);
  const costume = recipe.costume_visible_region_only as { description?: string } | undefined;
  if (costume?.description) lines.push(`Style: ${costume.description}`);
  const expr = recipe.facial_expression as { description?: string } | undefined;
  if (expr?.description) lines.push(`Expression: ${expr.description}`);
  const extra = recipe.additional_elements as { description?: string } | undefined;
  if (extra?.description) lines.push(`Composition: ${extra.description}`);
  return lines;
}

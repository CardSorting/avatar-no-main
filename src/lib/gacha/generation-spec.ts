import type { CharacterMeta, Variation } from "../types";
import { portraitAvailable } from "./catalog";
import { isMysteryPlaceholderPortrait, resolveGenerationReferenceImage } from "./mystery-portrait";
import { recipeToPrompt, recipeToPromptForMysteryCharacter, variationRecipe } from "./recipes";

/** How OpenRouter should treat a forge pull job. */
export type GenerationMode = "text_to_image" | "image_to_image";

export type PortraitKind = "custom" | "mystery" | "missing";

export interface PullGenerationSpec {
  mode: GenerationMode;
  portraitKind: PortraitKind;
  prompt: string;
  referenceImage: string | null;
  characterId: string;
  variationId: string;
}

export type PullGenerationSpecResult =
  | PullGenerationSpec
  | { error: "missing_character_image" };

/**
 * Single source of truth for forge pull generation — prompt, mode, and reference
 * must stay aligned (industry pattern: generation spec factory).
 */
export function resolvePullGenerationSpec(
  character: CharacterMeta,
  variation: Variation,
): PullGenerationSpecResult {
  const recipe = variationRecipe(variation);
  const mystery = isMysteryPlaceholderPortrait(character.imagePath);

  if (mystery) {
    return {
      mode: "text_to_image",
      portraitKind: "mystery",
      prompt: recipeToPromptForMysteryCharacter(variation.name, recipe, character.name),
      referenceImage: null,
      characterId: character.id,
      variationId: variation.id,
    };
  }

  if (!portraitAvailable(character)) {
    return { error: "missing_character_image" };
  }

  const referenceImage = resolveGenerationReferenceImage(character.imagePath);
  if (!referenceImage) {
    return { error: "missing_character_image" };
  }

  return {
    mode: "image_to_image",
    portraitKind: "custom",
    prompt: recipeToPrompt(variation.name, recipe, character.name),
    referenceImage,
    characterId: character.id,
    variationId: variation.id,
  };
}

/** Pre-dispatch invariant — mode and referenceImage must agree. */
export function validateGenerationSpec(input: {
  mode?: GenerationMode | null;
  prompt: string;
  referenceImage?: string | null;
}): string | null {
  const mode =
    input.mode ??
    (input.referenceImage ? "image_to_image" : "text_to_image");

  if (mode === "image_to_image" && !input.referenceImage) {
    return "missing_reference_image";
  }
  if (mode === "text_to_image" && input.referenceImage) {
    return "unexpected_reference_image";
  }
  if (mode === "image_to_image" && input.prompt.includes("Transform this portrait") === false) {
    // Style-edit prompts require img2img; allow collection/programmatic prompts without marker.
    return null;
  }
  return null;
}

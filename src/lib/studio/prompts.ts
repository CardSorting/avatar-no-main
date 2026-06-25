import { findPreset, ART_STYLES, COMPOSITIONS, BACKGROUNDS, EXPRESSIONS } from "./presets";
import type { StudioCustomization } from "./types";

/** Prompt for transforming an uploaded photo into a headshot PFP base. */
export function headshotFromPhotoPrompt(): string {
  return [
    "Transform this photo into a polished anime-style PFP headshot avatar.",
    "Preserve the person's exact facial features, bone structure, skin tone, hair color, and expression from the reference.",
    "Head-and-shoulders portrait, looking at viewer, clean soft gradient background.",
    "Living anime character portrait — not a figurine, collectible figure, statue, or sculpture.",
    "Square 1:1 solo avatar portrait, masterpiece, best quality, highly detailed.",
  ].join(" ");
}

/** Prompt for applying art style + composition customization over a headshot base. */
export function customizeAvatarPrompt(custom: StudioCustomization, styleName: string): string {
  const art = findPreset(ART_STYLES, custom.artStyleId);
  const comp = findPreset(COMPOSITIONS, custom.compositionId);
  const bg = findPreset(BACKGROUNDS, custom.backgroundId);
  const expr = findPreset(EXPRESSIONS, custom.expressionId);

  const parts = [
    `Transform this portrait into ${styleName} creator PFP style.`,
    "Preserve the subject's exact face, bone structure, hairstyle, and identity from the reference image.",
    `Art style: ${art?.recipeHint ?? "anime portrait"}.`,
    `Composition: ${comp?.recipeHint ?? "headshot"}.`,
    `Background: ${bg?.recipeHint ?? "soft gradient"}.`,
    `Facial expression: ${expr?.recipeHint ?? "confident"}.`,
  ];

  if (custom.accentColor) {
    parts.push(`Accent color palette: ${custom.accentColor}.`);
  }

  parts.push("Edit scope: apply style, background, and expression only — do not replace or genericize the character.");
  return parts.join(" ");
}

/** Prompt for minting a new variant from a published collection recipe. */
export function mintVariantPrompt(collectionTitle: string, recipeSections: string[]): string {
  return [
    `Generate a new collectible variant for the "${collectionTitle}" creator collection.`,
    "Preserve the base character's face and identity from the reference portrait.",
    ...recipeSections,
    "Unique variation — vary accessories and micro-details while keeping the core recipe identity.",
  ].join(" ");
}

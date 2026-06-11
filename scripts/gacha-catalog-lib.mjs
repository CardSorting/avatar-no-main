#!/usr/bin/env node
/**
 * Shared gacha catalog builders used by sync-gacha-from-collections.mjs.
 *
 * Collection characters share a category blueprint with layered accent slots
 * (2+ accent edits per SR/R print). Full recipes are expanded at runtime.
 */

import {
  CATEGORY_ACCENT_VARIANTS,
  CATEGORY_MASTERWORK,
  CATEGORY_R_ACCENT_VARIANTS,
  CATEGORY_SPOTLIGHT_VARIANTS,
  CASE_TOTAL,
  EXPECTED_VARIATIONS_PER_CHARACTER,
  R_PRINT_VARIANTS,
  SR_PRINT_VARIANTS,
  printRunForVariation,
} from './variant-pools/index.mjs';
import { categoryMeta } from './collection-recipes-lib.mjs';

export const COLLECTION_BLUEPRINT_ID = 'collection-standard';
export const BLUEPRINT_FORMAT = 'layer-blueprint-v2';

export function clone(value) {
  return structuredClone(value);
}

export function mergeRecipe(base, overlay) {
  const out = clone(base || {});

  for (const [key, value] of Object.entries(overlay || {})) {
    if (value && typeof value === 'object' && value.description && out[key]?.description) {
      out[key] = { description: `${out[key].description}; ${value.description}` };
    } else if (
      value &&
      typeof value === 'object' &&
      !Array.isArray(value) &&
      out[key] &&
      typeof out[key] === 'object'
    ) {
      out[key] = { ...out[key], ...value };
    } else {
      out[key] = clone(value);
    }
  }

  return out;
}

function categoryAccentVariants(categoryId) {
  return (CATEGORY_ACCENT_VARIANTS[categoryId] || []).map((variant) => ({
    ...variant,
    gachaTier: 'sr',
  }));
}

function categoryRAccentVariants(categoryId) {
  return (CATEGORY_R_ACCENT_VARIANTS[categoryId] || []).map((variant) => ({
    ...variant,
    gachaTier: 'r',
  }));
}

function pairLayers(primaryId, secondaryId) {
  if (!secondaryId || primaryId === secondaryId) return [primaryId];
  return [primaryId, secondaryId];
}

export function buildAccentCatalog() {
  const accents = {};

  const add = (variant, gachaTier) => {
    accents[variant.id] = {
      section: variant.section,
      description: variant.description,
      gachaTier,
    };
  };

  for (const variant of SR_PRINT_VARIANTS) add(variant, 'sr');
  for (const variant of R_PRINT_VARIANTS) add(variant, 'r');

  for (const variants of Object.values(CATEGORY_ACCENT_VARIANTS)) {
    for (const variant of variants) add(variant, 'sr');
  }

  for (const variants of Object.values(CATEGORY_R_ACCENT_VARIANTS)) {
    for (const variant of variants) add(variant, 'r');
  }

  for (const variant of Object.values(CATEGORY_SPOTLIGHT_VARIANTS)) {
    add(variant, 'ssr');
  }

  return accents;
}

export function buildCategorySlots(category) {
  const categoryAccents = categoryAccentVariants(category.id);
  const categoryRAccents = categoryRAccentVariants(category.id);
  const spotlightVariant = CATEGORY_SPOTLIGHT_VARIANTS[category.id];

  const spotlightSlots = spotlightVariant
    ? [
        {
          id: spotlightVariant.id,
          gachaTier: 'ssr',
          collectionTier: 1,
          variantKind: 'mixed_spotlight',
          layers: pairLayers(spotlightVariant.id, categoryAccents[0]?.id),
        },
      ]
    : [];

  const categoryAccentSlots = categoryAccents.map((variant, index) => ({
    id: variant.id,
    gachaTier: 'sr',
    collectionTier: 1,
    variantKind: 'mixed_category_accent',
    layers: pairLayers(variant.id, SR_PRINT_VARIANTS[index % SR_PRINT_VARIANTS.length]?.id),
  }));

  const srPrintSlots = SR_PRINT_VARIANTS.map((variant, index) => ({
    id: variant.id,
    gachaTier: variant.gachaTier,
    collectionTier: 1,
    variantKind: 'mixed_sr_print',
    layers: pairLayers(variant.id, categoryAccents[index % categoryAccents.length]?.id),
  }));

  const categoryRSlots = categoryRAccents.map((variant, index) => ({
    id: variant.id,
    gachaTier: 'r',
    collectionTier: 1,
    variantKind: 'mixed_category_r_accent',
    layers: pairLayers(variant.id, R_PRINT_VARIANTS[index % R_PRINT_VARIANTS.length]?.id),
  }));

  const rPrintSlots = R_PRINT_VARIANTS.map((variant, index) => ({
    id: variant.id,
    gachaTier: variant.gachaTier,
    collectionTier: 1,
    variantKind: 'mixed_r_print',
    layers: pairLayers(variant.id, categoryRAccents[index % categoryRAccents.length]?.id),
  }));

  const slots = [
    {
      id: 'archetype',
      gachaTier: 'ssr',
      collectionTier: 1,
      variantKind: 'signature',
      base: 'archetype',
    },
    ...spotlightSlots,
    {
      id: 'ascended',
      gachaTier: 'ur',
      collectionTier: 2,
      variantKind: 'signature',
      base: 'ascended',
    },
    {
      id: 'mythic',
      gachaTier: 'ur',
      collectionTier: 3,
      variantKind: 'masterwork',
      base: 'mythic',
    },
    ...categoryAccentSlots,
    ...srPrintSlots,
    ...categoryRSlots,
    ...rPrintSlots,
  ];

  const tierCounts = slots.reduce(
    (acc, slot) => {
      acc[slot.gachaTier] = (acc[slot.gachaTier] || 0) + 1;
      return acc;
    },
    { ur: 0, ssr: 0, sr: 0, r: 0 },
  );

  const slotsWithPrintRuns = slots.map((slot) => ({
    ...slot,
    copiesPerCase: printRunForVariation(slot.gachaTier, tierCounts),
  }));

  return { slots: slotsWithPrintRuns, tierCounts };
}

export function buildCollectionBlueprint(recipes) {
  const accents = buildAccentCatalog();
  const categories = {};

  for (const category of recipes.categories || []) {
    const { slots, tierCounts } = buildCategorySlots(category);
    const meta = categoryMeta[category.id] || {};

    categories[category.id] = {
      spotlight: CATEGORY_SPOTLIGHT_VARIANTS[category.id]?.id || null,
      tierCounts,
      ascendedOverlay: meta.ascended || {},
      mythicOverlay: CATEGORY_MASTERWORK[category.id] || meta.ascended || {},
      slots,
    };
  }

  const sample = categories[recipes.categories?.[0]?.id];

  return {
    id: COLLECTION_BLUEPRINT_ID,
    format: BLUEPRINT_FORMAT,
    version: 2,
    caseTotal: CASE_TOTAL,
    expectedVariationsPerCharacter: EXPECTED_VARIATIONS_PER_CHARACTER,
    accents,
    categories,
    tierCounts: sample?.tierCounts || {},
  };
}

/** Expand layered slots into full variation payloads (used by tests / legacy tooling). */
export function expandSlotsToVariations(category, edit, slots) {
  const characterName = recipeIdToName(edit.id);
  const archetypeRecipe = edit.recipe;
  const ascendedRecipe = mergeRecipe(archetypeRecipe, categoryMeta[category.id]?.ascended || {});
  const mythicRecipe = mergeRecipe(
    ascendedRecipe,
    CATEGORY_MASTERWORK[category.id] || categoryMeta[category.id]?.ascended || {},
  );

  const meta = {
    collectionCategory: category.id,
    collectionRecipeId: edit.id,
  };

  const accents = buildAccentCatalog();

  const resolveBase = (base) => {
    switch (base) {
      case 'ascended':
        return ascendedRecipe;
      case 'mythic':
        return mythicRecipe;
      default:
        return archetypeRecipe;
    }
  };

  const applyLayers = (baseRecipe, layerIds = []) => {
    let recipe = clone(baseRecipe);
    for (const layerId of layerIds) {
      const accent = accents[layerId];
      if (!accent) continue;
      recipe = mergeRecipe(recipe, { [accent.section]: { description: accent.description } });
    }
    return recipe;
  };

  return slots.map((slot) => {
    const baseRecipe = slot.base ? resolveBase(slot.base) : archetypeRecipe;
    const recipe = applyLayers(baseRecipe, slot.layers || []);

    return {
      id: slot.id,
      name: slot.id === 'archetype' ? characterName : `${characterName} — ${titleCaseSlot(slot.id)}`,
      recipe: {
        ...recipe,
        ...meta,
        collectionTier: slot.collectionTier,
        gachaTier: slot.gachaTier,
        variantKind: slot.variantKind,
        printRun: { copiesPerCase: slot.copiesPerCase },
      },
    };
  });
}

function titleCaseSlot(slotId) {
  return slotId
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export function recipeIdToCharacterId(recipeId) {
  return recipeId.replace(/^pfp_/, '');
}

export function recipeIdToName(recipeId) {
  return recipeId
    .replace(/^pfp_/, '')
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

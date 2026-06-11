#!/usr/bin/env node
/**
 * Shared gacha catalog builders used by sync-gacha-from-collections.mjs.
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

export function withMeta(recipe, meta, tierCounts) {
  const next = {
    ...clone(recipe),
    collectionTier: meta.collectionTier,
    collectionCategory: meta.collectionCategory,
    collectionRecipeId: meta.collectionRecipeId,
    ...(meta.gachaTier ? { gachaTier: meta.gachaTier } : {}),
    ...(meta.variantKind ? { variantKind: meta.variantKind } : {}),
  };

  if (meta.gachaTier) {
    next.printRun = { copiesPerCase: printRunForVariation(meta.gachaTier, tierCounts) };
  }

  return next;
}

export function accentRecipe(base, variant) {
  const recipe = clone(base);
  recipe[variant.section] = { description: variant.description };
  return recipe;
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

export function buildVariationBlueprints(category, edit) {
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

  const spotlightVariant = CATEGORY_SPOTLIGHT_VARIANTS[category.id];
  const spotlightPrints = spotlightVariant
    ? [
        {
          id: spotlightVariant.id,
          name: `${characterName} — ${spotlightVariant.name}`,
          gachaTier: 'ssr',
          collectionTier: 1,
          variantKind: 'spotlight',
          recipe: accentRecipe(archetypeRecipe, spotlightVariant),
        },
      ]
    : [];

  const categoryAccents = categoryAccentVariants(category.id).map((variant) => ({
    id: variant.id,
    name: `${characterName} — ${variant.name}`,
    gachaTier: 'sr',
    collectionTier: 1,
    variantKind: 'category_accent',
    recipe: accentRecipe(archetypeRecipe, variant),
  }));

  const srPrints = SR_PRINT_VARIANTS.map((variant) => ({
    id: variant.id,
    name: `${characterName} — ${variant.name}`,
    gachaTier: variant.gachaTier,
    collectionTier: 1,
    variantKind: 'sr_print',
    recipe: accentRecipe(archetypeRecipe, variant),
  }));

  const categoryRAccents = categoryRAccentVariants(category.id).map((variant) => ({
    id: variant.id,
    name: `${characterName} — ${variant.name}`,
    gachaTier: variant.gachaTier,
    collectionTier: 1,
    variantKind: 'category_r_accent',
    recipe: accentRecipe(archetypeRecipe, variant),
  }));

  const rPrints = R_PRINT_VARIANTS.map((variant) => ({
    id: variant.id,
    name: `${characterName} — ${variant.name}`,
    gachaTier: variant.gachaTier,
    collectionTier: 1,
    variantKind: 'r_print',
    recipe: accentRecipe(archetypeRecipe, variant),
  }));

  return [
    {
      id: 'archetype',
      name: characterName,
      gachaTier: 'ssr',
      collectionTier: 1,
      variantKind: 'signature',
      recipe: archetypeRecipe,
    },
    ...spotlightPrints,
    {
      id: 'ascended',
      name: `Ascended ${characterName}`,
      gachaTier: 'ur',
      collectionTier: 2,
      variantKind: 'signature',
      recipe: ascendedRecipe,
    },
    {
      id: 'mythic',
      name: `Mythic ${characterName}`,
      gachaTier: 'ur',
      collectionTier: 3,
      variantKind: 'masterwork',
      recipe: mythicRecipe,
    },
    ...categoryAccents,
    ...srPrints,
    ...categoryRAccents,
    ...rPrints,
  ];
}

export function buildVariations(category, edit) {
  const blueprints = buildVariationBlueprints(category, edit);

  const meta = {
    collectionCategory: category.id,
    collectionRecipeId: edit.id,
  };

  const tierCounts = blueprints.reduce(
    (acc, item) => {
      acc[item.gachaTier] = (acc[item.gachaTier] || 0) + 1;
      return acc;
    },
    { ur: 0, ssr: 0, sr: 0, r: 0 },
  );

  const variations = blueprints.map((item) => ({
    id: item.id,
    name: item.name,
    recipe: withMeta(
      item.recipe,
      {
        ...meta,
        collectionTier: item.collectionTier,
        gachaTier: item.gachaTier,
        variantKind: item.variantKind,
      },
      tierCounts,
    ),
  }));

  if (variations.length < 8) {
    throw new Error(`Expected at least 8 variations for ${edit.id}, got ${variations.length}`);
  }

  return { variations, tierCounts };
}

export function buildCollectionBlueprintSample(category, edit) {
  const { variations, tierCounts } = buildVariations(category, edit);

  return {
    id: COLLECTION_BLUEPRINT_ID,
    version: 1,
    caseTotal: CASE_TOTAL,
    expectedVariationsPerCharacter: EXPECTED_VARIATIONS_PER_CHARACTER,
    tierCounts,
    slots: variations.map((variation) => ({
      id: variation.id,
      gachaTier: variation.recipe.gachaTier,
      variantKind: variation.recipe.variantKind,
      collectionTier: variation.recipe.collectionTier,
      copiesPerCase: variation.recipe.printRun.copiesPerCase,
    })),
  };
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

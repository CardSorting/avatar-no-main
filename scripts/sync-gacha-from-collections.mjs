#!/usr/bin/env node
/**
 * Mirrors scripts/collection-recipes.json into the gacha catalog:
 * - copies collection-recipes.json to priv/gacha/
 * - merges collection categories into index.json
 * - generates character manifests with ~104 inline variations each
 * - seeds placeholder portraits from an existing reference image
 *
 * Run: node scripts/expand-collection-recipes.mjs && node scripts/sync-gacha-from-collections.mjs
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { categoryMeta, loadRecipes, recipesPath } from './collection-recipes-lib.mjs';
import {
  CATEGORY_ACCENT_VARIANTS,
  CATEGORY_MASTERWORK,
  CATEGORY_R_ACCENT_VARIANTS,
  CATEGORY_SPOTLIGHT_VARIANTS,
  R_PRINT_VARIANTS,
  SR_PRINT_VARIANTS,
  printRunForVariation,
} from './recipe-variant-pools.mjs';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const gachaDir = path.join(rootDir, 'backend/priv/gacha');
const indexPath = path.join(gachaDir, 'index.json');
const mediaDir = path.join(gachaDir, 'media');
const placeholderSource = path.join(mediaDir, 'cipher_nine.png');

function recipeIdToCharacterId(recipeId) {
  return recipeId.replace(/^pfp_/, '');
}

function recipeIdToName(recipeId) {
  return recipeId
    .replace(/^pfp_/, '')
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

function clone(value) {
  return structuredClone(value);
}

function mergeRecipe(base, overlay) {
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

function withMeta(recipe, meta, tierCounts) {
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

function accentRecipe(base, variant) {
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

function buildVariations(category, edit) {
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

  const blueprints = [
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

  return variations;
}

function ensurePortrait(characterId) {
  const target = path.join(mediaDir, `${characterId}.png`);
  if (!fs.existsSync(target)) {
    if (!fs.existsSync(placeholderSource)) {
      throw new Error(`Missing placeholder portrait at ${placeholderSource}`);
    }
    fs.copyFileSync(placeholderSource, target);
  }
}

function mergeCategories(index) {
  const recipes = loadRecipes(recipesPath);
  const existing = new Map((index.categories || []).map((category) => [category.id, category]));

  for (const category of recipes.categories || []) {
    existing.set(category.id, {
      id: category.id,
      name: category.name,
      description: category.description,
      collection: true,
    });
  }

  return [...existing.values()].sort((a, b) => a.id.localeCompare(b.id));
}

function writeCharacterManifest(category, edit) {
  const characterId = recipeIdToCharacterId(edit.id);
  const categoryDir = path.join(gachaDir, 'characters', category.id);
  fs.mkdirSync(categoryDir, { recursive: true });

  ensurePortrait(characterId);

  const variations = buildVariations(category, edit);
  const manifest = {
    id: characterId,
    name: recipeIdToName(edit.id),
    category: category.id,
    image: `../../media/${characterId}.png`,
    collectionCategory: category.id,
    collectionRecipeId: edit.id,
    variationCount: variations.length,
    variations,
  };

  const manifestPath = path.join(categoryDir, `${characterId}.json`);
  fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  return { manifestPath, variationCount: variations.length };
}

function main() {
  const recipes = loadRecipes(recipesPath);
  const collectionDest = path.join(gachaDir, 'collection-recipes.json');
  fs.copyFileSync(recipesPath, collectionDest);

  const index = JSON.parse(fs.readFileSync(indexPath, 'utf8'));
  index.categories = mergeCategories(index);
  fs.writeFileSync(indexPath, `${JSON.stringify(index, null, 2)}\n`);

  let manifestCount = 0;
  let variationTotal = 0;

  for (const category of recipes.categories || []) {
    const tierOne = (category.collectionTiers || []).find((tier) => tier.tier === 1);
    for (const edit of tierOne?.styleEdits || []) {
      const { variationCount } = writeCharacterManifest(category, edit);
      manifestCount += 1;
      variationTotal += variationCount;
    }
  }

  console.log(`Synced collection recipes -> ${collectionDest}`);
  console.log(`Updated categories in ${indexPath} (${index.categories.length} total)`);
  console.log(`Wrote ${manifestCount} character manifests (${variationTotal} total print variants)`);
}

main();

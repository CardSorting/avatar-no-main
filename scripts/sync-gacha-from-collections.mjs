#!/usr/bin/env node
/**
 * Mirrors scripts/collection-recipes.json into the gacha catalog:
 * - copies collection-recipes.json to priv/gacha/
 * - merges collection categories into index.json
 * - writes slim character manifests + variation sidecars
 * - writes category indexes and a shared variation blueprint
 *
 * Run: node scripts/expand-collection-recipes.mjs && node scripts/sync-gacha-from-collections.mjs
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadRecipes, recipesPath } from './collection-recipes-lib.mjs';
import {
  COLLECTION_BLUEPRINT_ID,
  buildCollectionBlueprintSample,
  buildVariations,
  recipeIdToCharacterId,
  recipeIdToName,
} from './gacha-catalog-lib.mjs';
import { EXPECTED_VARIATIONS_PER_CHARACTER } from './variant-pools/index.mjs';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const gachaDir = path.join(rootDir, 'backend/priv/gacha');
const indexPath = path.join(gachaDir, 'index.json');
const categoriesDir = path.join(gachaDir, 'categories');
const blueprintsDir = path.join(gachaDir, 'blueprints');
const mediaDir = path.join(gachaDir, 'media');
const placeholderSource = path.join(mediaDir, 'cipher_nine.png');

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

  const { variations } = buildVariations(category, edit);
  const variationsFile = `${characterId}.variations.json`;

  const manifest = {
    id: characterId,
    name: recipeIdToName(edit.id),
    category: category.id,
    image: `../../media/${characterId}.png`,
    collectionCategory: category.id,
    collectionRecipeId: edit.id,
    variationBlueprint: COLLECTION_BLUEPRINT_ID,
    variationsFile,
    variationCount: variations.length,
    baseRecipe: edit.recipe,
  };

  const manifestPath = path.join(categoryDir, `${characterId}.json`);
  const variationsPath = path.join(categoryDir, variationsFile);

  fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  fs.writeFileSync(variationsPath, `${JSON.stringify({ variations }, null, 2)}\n`);

  return { manifestPath, variationCount: variations.length, characterId };
}

function writeCategoryIndexes(recipes, categoryCharacters) {
  fs.mkdirSync(categoriesDir, { recursive: true });

  for (const category of recipes.categories || []) {
    const characterIds = categoryCharacters.get(category.id) || [];
    const index = {
      id: category.id,
      name: category.name,
      description: category.description,
      collection: true,
      variationBlueprint: COLLECTION_BLUEPRINT_ID,
      characterCount: characterIds.length,
      characterIds: characterIds.sort(),
    };

    fs.writeFileSync(
      path.join(categoriesDir, `${category.id}.json`),
      `${JSON.stringify(index, null, 2)}\n`,
    );
  }
}

function writeCollectionBlueprint(recipes) {
  fs.mkdirSync(blueprintsDir, { recursive: true });

  const firstCategory = recipes.categories?.[0];
  const firstEdit = firstCategory?.collectionTiers?.find((tier) => tier.tier === 1)?.styleEdits?.[0];
  if (!firstCategory || !firstEdit) {
    throw new Error('Could not sample a collection character for blueprint generation');
  }

  const blueprint = buildCollectionBlueprintSample(firstCategory, firstEdit);
  fs.writeFileSync(
    path.join(blueprintsDir, `${COLLECTION_BLUEPRINT_ID}.json`),
    `${JSON.stringify(blueprint, null, 2)}\n`,
  );
}

function main() {
  const recipes = loadRecipes(recipesPath);
  const collectionDest = path.join(gachaDir, 'collection-recipes.json');
  fs.copyFileSync(recipesPath, collectionDest);

  const index = JSON.parse(fs.readFileSync(indexPath, 'utf8'));
  index.categories = mergeCategories(index);
  index.collectionBlueprint = COLLECTION_BLUEPRINT_ID;
  index.expectedVariationsPerCharacter = EXPECTED_VARIATIONS_PER_CHARACTER;
  fs.writeFileSync(indexPath, `${JSON.stringify(index, null, 2)}\n`);

  let manifestCount = 0;
  let variationTotal = 0;
  const categoryCharacters = new Map();

  for (const category of recipes.categories || []) {
    const tierOne = (category.collectionTiers || []).find((tier) => tier.tier === 1);
    const ids = [];

    for (const edit of tierOne?.styleEdits || []) {
      const { variationCount, characterId } = writeCharacterManifest(category, edit);
      manifestCount += 1;
      variationTotal += variationCount;
      ids.push(characterId);
    }

    categoryCharacters.set(category.id, ids);
  }

  writeCategoryIndexes(recipes, categoryCharacters);
  writeCollectionBlueprint(recipes);

  console.log(`Synced collection recipes -> ${collectionDest}`);
  console.log(`Updated categories in ${indexPath} (${index.categories.length} total)`);
  console.log(`Wrote ${manifestCount} slim manifests + variation sidecars (${variationTotal} total print variants)`);
  console.log(`Wrote category indexes -> ${categoriesDir}`);
  console.log(`Wrote blueprint -> ${path.join(blueprintsDir, `${COLLECTION_BLUEPRINT_ID}.json`)}`);
}

main();

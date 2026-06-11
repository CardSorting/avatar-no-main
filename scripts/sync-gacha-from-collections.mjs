#!/usr/bin/env node
/**
 * Mirrors scripts/collection-recipes.json into the gacha catalog:
 * - copies collection-recipes.json to priv/gacha/
 * - merges collection categories into index.json
 * - writes slim character manifests (blueprint-driven layered slots)
 * - writes a single character-index.json for fast Catalog.load_index/0
 *
 * Run: node scripts/expand-collection-recipes.mjs && node scripts/sync-gacha-from-collections.mjs
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadRecipes, recipesPath } from './collection-recipes-lib.mjs';
import {
  COLLECTION_BLUEPRINT_ID,
  buildCollectionBlueprint,
  recipeIdToCharacterId,
  recipeIdToName,
} from './gacha-catalog-lib.mjs';
import { EXPECTED_VARIATIONS_PER_CHARACTER } from './variant-pools/index.mjs';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const gachaDir = path.join(rootDir, 'backend/priv/gacha');
const indexPath = path.join(gachaDir, 'index.json');
const characterIndexPath = path.join(gachaDir, 'character-index.json');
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

function removeLegacySidecars(categoryDir) {
  if (!fs.existsSync(categoryDir)) return;
  for (const entry of fs.readdirSync(categoryDir)) {
    if (entry.endsWith('.variations.json')) {
      fs.unlinkSync(path.join(categoryDir, entry));
    }
  }
}

function writeCharacterManifest(category, edit, variationCount) {
  const characterId = recipeIdToCharacterId(edit.id);
  const categoryDir = path.join(gachaDir, 'characters', category.id);

  ensurePortrait(characterId);

  const manifest = {
    id: characterId,
    name: recipeIdToName(edit.id),
    category: category.id,
    image: `../../media/${characterId}.png`,
    collectionCategory: category.id,
    collectionRecipeId: edit.id,
    variationBlueprint: COLLECTION_BLUEPRINT_ID,
    variationCount,
  };

  const manifestPath = path.join(categoryDir, `${characterId}.json`);
  fs.writeFileSync(manifestPath, `${JSON.stringify(manifest)}\n`);
  return { manifestPath, variationCount, characterId };
}

function writeCategoryIndexes(recipes, categoryCharacters, blueprint) {
  fs.mkdirSync(categoriesDir, { recursive: true });

  for (const category of recipes.categories || []) {
    const characterIds = categoryCharacters.get(category.id) || [];
    const categoryBlueprint = blueprint.categories[category.id] || {};
    const index = {
      id: category.id,
      name: category.name,
      description: category.description,
      collection: true,
      variationBlueprint: COLLECTION_BLUEPRINT_ID,
      characterCount: characterIds.length,
      variationCount: categoryBlueprint.slots?.length || 0,
      characterIds: characterIds.sort(),
    };

    fs.writeFileSync(
      path.join(categoriesDir, `${category.id}.json`),
      `${JSON.stringify(index)}\n`,
    );
  }
}

function indexLegacyCharacters(index) {
  const entries = [];

  for (const category of index.categories || []) {
    if (category.collection) continue;

    const categoryDir = path.join(gachaDir, 'characters', category.id);
    if (!fs.existsSync(categoryDir)) continue;

    for (const file of fs.readdirSync(categoryDir)) {
      if (!file.endsWith('.json') || file.endsWith('.variations.json')) continue;

      const manifestPath = path.join(categoryDir, file);
      const json = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
      entries.push({
        id: json.id,
        name: json.name,
        category: json.category || category.id,
        image: json.image,
        collection: false,
        variationCount: json.variationCount || (index.variations || []).length,
        manifestPath: path.relative(gachaDir, manifestPath),
      });
    }
  }

  return entries.sort((a, b) => a.id.localeCompare(b.id));
}

function writeCharacterIndex(collectionEntries, legacyEntries, blueprint) {
  const characters = [...collectionEntries, ...legacyEntries].sort((a, b) =>
    a.id.localeCompare(b.id),
  );

  fs.writeFileSync(
    characterIndexPath,
    `${JSON.stringify(
      {
        format: 'character-index-v1',
        variationBlueprint: COLLECTION_BLUEPRINT_ID,
        expectedVariationsPerCharacter: EXPECTED_VARIATIONS_PER_CHARACTER,
        characterCount: characters.length,
        characters,
      },
      null,
      2,
    )}\n`,
  );
}

function main() {
  const recipes = loadRecipes(recipesPath);
  const blueprint = buildCollectionBlueprint(recipes);
  const collectionDest = path.join(gachaDir, 'collection-recipes.json');
  fs.copyFileSync(recipesPath, collectionDest);

  const index = JSON.parse(fs.readFileSync(indexPath, 'utf8'));
  index.categories = mergeCategories(index);
  index.collectionBlueprint = COLLECTION_BLUEPRINT_ID;
  index.expectedVariationsPerCharacter = EXPECTED_VARIATIONS_PER_CHARACTER;
  fs.writeFileSync(indexPath, `${JSON.stringify(index, null, 2)}\n`);

  fs.mkdirSync(blueprintsDir, { recursive: true });
  fs.writeFileSync(
    path.join(blueprintsDir, `${COLLECTION_BLUEPRINT_ID}.json`),
    `${JSON.stringify(blueprint, null, 2)}\n`,
  );

  let manifestCount = 0;
  let variationTotal = 0;
  const categoryCharacters = new Map();
  const collectionIndexEntries = [];

  for (const category of recipes.categories || []) {
    const categoryDir = path.join(gachaDir, 'characters', category.id);
    fs.mkdirSync(categoryDir, { recursive: true });
    removeLegacySidecars(categoryDir);

    const tierOne = (category.collectionTiers || []).find((tier) => tier.tier === 1);
    const variationCount = blueprint.categories[category.id]?.slots?.length || 0;
    const ids = [];

    for (const edit of tierOne?.styleEdits || []) {
      const { characterId } = writeCharacterManifest(category, edit, variationCount);
      manifestCount += 1;
      variationTotal += variationCount;
      ids.push(characterId);

      collectionIndexEntries.push({
        id: characterId,
        name: recipeIdToName(edit.id),
        category: category.id,
        image: `../../media/${characterId}.png`,
        collection: true,
        collectionRecipeId: edit.id,
        variationBlueprint: COLLECTION_BLUEPRINT_ID,
        variationCount,
        manifestPath: `characters/${category.id}/${characterId}.json`,
      });
    }

    categoryCharacters.set(category.id, ids);
  }

  writeCategoryIndexes(recipes, categoryCharacters, blueprint);
  writeCharacterIndex(collectionIndexEntries, indexLegacyCharacters(index), blueprint);

  console.log(`Synced collection recipes -> ${collectionDest}`);
  console.log(`Updated categories in ${indexPath} (${index.categories.length} total)`);
  console.log(
    `Wrote ${manifestCount} blueprint-driven manifests (${variationTotal} total layered print slots)`,
  );
  console.log(`Wrote character index -> ${characterIndexPath}`);
  console.log(`Wrote category indexes -> ${categoriesDir}`);
  console.log(`Wrote layered blueprint -> ${path.join(blueprintsDir, `${COLLECTION_BLUEPRINT_ID}.json`)}`);
}

main();

#!/usr/bin/env node
/**
 * Build collection-recipe × character × artist combinations for Anima model.
 *
 * Each combo uses a two-stage pipeline:
 *   1. Base PFP — Danbooru character + @artist (anima, randomized composition)
 *   2. Recipe edit — costume, accessories, VFX, background (Gemini image edit)
 *
 * Env:
 *   ANIMADEX_CHARACTERS_PER_RECIPE — characters rotated per recipe (default 1)
 *   ANIMADEX_ARTISTS_PER_CHARACTER — artists per character×recipe (default 3)
 *   ANIMADEX_MAX_PER_BATCH         — jobs per batch recipe file (default 100)
 *
 * Usage:
 *   node scripts/build-animadex-collections.mjs
 *   node scripts/build-animadex-collections.mjs --reset-progress
 */

import fs from 'node:fs';
import path from 'node:path';
import { loadGachaRecipeCategories, loadRecipes } from './collection-recipes-lib.mjs';
import {
  buildCombinations,
  buildProgramRecipe,
  combinationsPath,
  dataDir,
  ensureAnimadexDirs,
  loadArtists,
  loadCharacters,
  manifestPath,
  parseVariationTiers,
  recipesDir,
  resetGenerationProgress,
  safeCollectionId,
  seedFromSamples,
} from './animadex-catalog-lib.mjs';

function parseArgs(argv) {
  const opts = {
    charactersPerRecipe: Number(process.env.ANIMADEX_CHARACTERS_PER_RECIPE) || 1,
    artistsPerCharacter: Number(process.env.ANIMADEX_ARTISTS_PER_CHARACTER) || 3,
    maxPerBatch: Number(process.env.ANIMADEX_MAX_PER_BATCH) || 100,
    variationTiers: parseVariationTiers(process.env.ANIMADEX_VARIATION_TIERS),
    resetProgress: false,
  };

  for (let i = 2; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--characters-per-recipe') opts.charactersPerRecipe = Number(argv[++i]);
    else if (arg === '--artists-per-character') opts.artistsPerCharacter = Number(argv[++i]);
    else if (arg === '--max-per-batch') opts.maxPerBatch = Number(argv[++i]);
    else if (arg === '--variations') opts.variationTiers = parseVariationTiers(argv[++i]);
    else if (arg === '--reset-progress') opts.resetProgress = true;
    else if (arg === '--help') {
      console.log(`Usage: node scripts/build-animadex-collections.mjs [options]

Options:
  --characters-per-recipe N   Characters rotated per gacha recipe (default 1)
  --artists-per-character N   Artists per character×recipe (default 3)
  --max-per-batch N           Max jobs per batch recipe file (default 100)
  --variations LIST         Comma tiers: base,ascended,mythic (default base,ascended)
`);
      process.exit(0);
    }
  }
  return opts;
}

function main() {
  const opts = parseArgs(process.argv);
  ensureAnimadexDirs();

  if (!fs.existsSync(path.join(dataDir, 'characters.csv'))) {
    seedFromSamples();
  }

  const characters = loadCharacters();
  const artists = loadArtists();
  const gachaCategories = loadGachaRecipeCategories(loadRecipes());

  if (characters.length < 5 || artists.length < 5) {
    console.error(
      'Catalog too small. Run: npm run import:animadex-bulk -- --characters 5000 --artists 5000',
    );
    process.exit(1);
  }

  if (!gachaCategories.length) {
    console.error('No gacha collection recipes found in scripts/collection-recipes.json');
    process.exit(1);
  }

  const built = buildCombinations(characters, artists, gachaCategories, {
    charactersPerRecipe: opts.charactersPerRecipe,
    artistsPerCharacter: opts.artistsPerCharacter,
    maxPerBatch: opts.maxPerBatch,
    variationTiers: opts.variationTiers,
  });

  fs.mkdirSync(recipesDir, { recursive: true });
  for (const entry of fs.readdirSync(recipesDir, { withFileTypes: true })) {
    const target = path.join(recipesDir, entry.name);
    if (entry.isFile() && entry.name.endsWith('.json')) fs.unlinkSync(target);
  }

  const recipeFiles = [];
  for (const collection of built.collections) {
    const collectionKey = safeCollectionId(collection.id);
    for (let batchIndex = 0; batchIndex < collection.batches.length; batchIndex += 1) {
      const batch = collection.batches[batchIndex];
      const recipeId = `${collectionKey}_batch_${batchIndex + 1}`;
      const recipe = {
        id: recipeId,
        collectionId: collection.id,
        collectionName: collection.name,
        model: 'anima',
        description: `AnimaDex ${collection.name} — recipe×character×artist PFP (${batch.length} jobs)`,
        program: buildProgramRecipe(batch, { id: recipeId }),
        jobs: batch.map((combo) => ({
          id: combo.id,
          pipeline: combo.pipeline,
          basePrompt: combo.basePrompt,
          baseNegativePrompt: combo.baseNegativePrompt,
          baseModel: combo.baseModel,
          baseSeed: combo.baseSeed,
          editPrompt: combo.editPrompt,
          editModel: combo.editModel,
          prompt: combo.basePrompt,
          edit: combo.editPrompt,
          negativePrompt: combo.baseNegativePrompt,
          model: combo.model,
          steps: combo.steps,
          cfg: combo.cfg,
          scheduler: combo.scheduler,
          recipeId: combo.recipeId,
          variation: combo.variation,
          character: combo.character,
          artist: combo.artist,
          collectionId: combo.collectionId,
          collectionName: combo.collectionName,
        })),
      };

      const filePath = path.join(recipesDir, `${recipeId}.json`);
      fs.writeFileSync(filePath, `${JSON.stringify(recipe, null, 2)}\n`, 'utf8');
      recipeFiles.push({
        id: recipeId,
        path: filePath,
        collectionId: collection.id,
        collectionName: collection.name,
        jobCount: batch.length,
      });
    }
  }

  const manifest = {
    generatedAt: new Date().toISOString(),
    model: 'anima',
    promptStrategy: 'base_edit_character_then_recipe',
    stats: built.stats,
    collections: built.collections.map((c) => ({
      id: c.id,
      name: c.name,
      recipeCount: c.recipeCount,
      combinationCount: c.combinationCount,
      batchCount: c.batchCount,
    })),
    recipeFiles,
  };

  fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  fs.writeFileSync(combinationsPath, `${JSON.stringify(built.combinations, null, 2)}\n`, 'utf8');

  if (opts.resetProgress) {
    resetGenerationProgress();
    console.log('Generation progress reset.');
  }

  console.log('AnimaDex mixed collection combinations built');
  console.log(`  Gacha categories: ${built.stats.collections}`);
  console.log(`  Collection recipes: ${built.stats.recipes}`);
  console.log(`  Characters: ${built.stats.characters}`);
  console.log(`  Artists: ${built.stats.artists}`);
  console.log(`  Combinations: ${built.stats.combinations}`);
  console.log(`  Variation tiers: ${built.stats.variationTiers.join(', ')}`);
  console.log(`\nManifest: ${manifestPath}`);
  console.log(`Combinations: ${combinationsPath}`);

  console.log('\nGacha collections:');
  for (const collection of built.collections) {
    console.log(
      `  ${collection.name} (${collection.id}): ${collection.recipeCount} recipes → ${collection.combinationCount} combos in ${collection.batchCount} batch(es)`,
    );
  }

  console.log('\nSample base prompt:');
  if (built.combinations[0]) {
    const sample = built.combinations[0];
    console.log(`  ${sample.basePrompt.slice(0, 240)}...`);
    console.log('\nSample edit prompt:');
    console.log(`  ${sample.editPrompt.slice(0, 240)}...`);
  }

  console.log('\nNext:');
  console.log('  npm run build:animadex -- --reset-progress');
  console.log('  npm run generate:animadex -- --dry-run --limit 3');
  console.log('  npm run populate:animadex -- --collection mythic_beasts --limit 5');
}

main();

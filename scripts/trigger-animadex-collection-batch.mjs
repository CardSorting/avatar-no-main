#!/usr/bin/env node
/**
 * Trigger AnimaDex collection batch generation (admin flux-2-klein-9b API).
 * Wraps generate-animadex-collection.mts with manifest-aware batch selection.
 *
 * Usage:
 *   node scripts/trigger-animadex-collection-batch.mjs --dry-run
 *   node scripts/trigger-animadex-collection-batch.mjs --collection genshin_impact
 *   node scripts/trigger-animadex-collection-batch.mjs --all --limit-per-batch 20
 */

import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { manifestPath, recipesDir } from './animadex-catalog-lib.mjs';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function parseArgs(argv) {
  const opts = {
    dryRun: false,
    collection: process.env.ANIMADEX_COLLECTION || '',
    all: false,
    limitPerBatch: Number(process.env.ANIMADEX_LIMIT_PER_BATCH) || 0,
    recipe: '',
  };

  for (let i = 2; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--dry-run') opts.dryRun = true;
    else if (arg === '--collection') opts.collection = argv[++i] ?? '';
    else if (arg === '--all') opts.all = true;
    else if (arg === '--limit-per-batch') opts.limitPerBatch = Number(argv[++i]);
    else if (arg === '--recipe') opts.recipe = argv[++i] ?? '';
    else if (arg === '--help') {
      console.log(`Usage: node scripts/trigger-animadex-collection-batch.mjs [options]

Options:
  --dry-run                 Preview without calling admin API
  --collection ID           Run one copyright collection
  --all                     Run every batch recipe in manifest order
  --limit-per-batch N       Cap jobs per recipe invocation
  --recipe FILE             Single recipe filename under collection/animadex/recipes/
`);
      process.exit(0);
    }
  }
  return opts;
}

function runGenerate(args) {
  return new Promise((resolve, reject) => {
    const child = spawn('npx', ['tsx', 'scripts/generate-animadex-collection.mts', ...args], {
      cwd: rootDir,
      stdio: 'inherit',
      env: process.env,
    });
    child.on('exit', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`generate exited with code ${code}`));
    });
  });
}

async function main() {
  const opts = parseArgs(process.argv);

  if (!fs.existsSync(manifestPath)) {
    console.error('Missing manifest. Run:');
    console.error('  node scripts/fetch-animadex-catalog.mjs');
    console.error('  node scripts/build-animadex-collections.mjs');
    process.exit(1);
  }

  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  let recipes = manifest.recipeFiles ?? [];

  if (opts.recipe) {
    recipes = recipes.filter((r) => r.id === opts.recipe || r.path.endsWith(opts.recipe));
    if (!recipes.length) {
      const direct = path.join(recipesDir, opts.recipe.endsWith('.json') ? opts.recipe : `${opts.recipe}.json`);
      if (!fs.existsSync(direct)) {
        console.error(`Recipe not found: ${opts.recipe}`);
        process.exit(1);
      }
      recipes = [{ id: opts.recipe, path: direct, jobCount: '?' }];
    }
  } else if (opts.collection) {
    recipes = recipes.filter((r) => r.collectionId === opts.collection);
    if (!recipes.length) {
      console.error(`No recipes for collection: ${opts.collection}`);
      console.error('Available:', [...new Set((manifest.recipeFiles ?? []).map((r) => r.collectionId))].join(', '));
      process.exit(1);
    }
  } else if (!opts.all) {
    const first = recipes[0];
    if (!first) {
      console.error('No recipes in manifest.');
      process.exit(1);
    }
    recipes = [first];
    console.log(`No --collection/--all specified; running first batch: ${first.collectionName} (${first.id})`);
  }

  console.log(`AnimaDex batch trigger — ${recipes.length} recipe(s), model: flux-2-klein-9b`);
  if (opts.dryRun) console.log('(dry-run)');

  for (const [index, recipe] of recipes.entries()) {
    console.log(`\n=== Batch ${index + 1}/${recipes.length}: ${recipe.collectionName} — ${recipe.id} (${recipe.jobCount} jobs) ===`);
    const args = ['--recipe', recipe.path];
    if (opts.dryRun) args.push('--dry-run');
    if (opts.limitPerBatch > 0) args.push('--limit', String(opts.limitPerBatch));
    await runGenerate(args);
  }

  console.log('\nAll requested AnimaDex batches finished.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

#!/usr/bin/env node
/**
 * Populate AnimaDex collections: gacha recipe × character × artist PFP portraits.
 *
 * Usage:
 *   node scripts/populate-animadex-collections.mjs --dry-run
 *   node scripts/populate-animadex-collections.mjs --daemon
 *   node scripts/populate-animadex-collections.mjs --collection mythic_beasts --limit 5
 */

import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { manifestPath } from './animadex-catalog-lib.mjs';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function parseArgs(argv) {
  const opts = {
    dryRun: false,
    daemon: false,
    collection: process.env.ANIMADEX_COLLECTION || '',
    limitPerBatch: Number(process.env.ANIMADEX_LIMIT_PER_BATCH) || 0,
    limit: Number(process.env.ANIMADEX_POPULATE_LIMIT) || 0,
  };

  for (let i = 2; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--dry-run') opts.dryRun = true;
    else if (arg === '--daemon') opts.daemon = true;
    else if (arg === '--collection') opts.collection = argv[++i] ?? '';
    else if (arg === '--limit-per-batch') opts.limitPerBatch = Number(argv[++i]);
    else if (arg === '--limit') opts.limit = Number(argv[++i]);
    else if (arg === '--help') {
      console.log(`Usage: node scripts/populate-animadex-collections.mjs [options]

Populate recipe×character×artist PFP images (anima model) following manifest batch order.

Options:
  --daemon              Start background daemon (continuous, one combo per tick)
  --dry-run             Preview without generating
  --collection ID       Only populate one gacha category (e.g. mythic_beasts)
  --limit-per-batch N   Cap jobs per recipe file per invocation
  --limit N             Stop after N total images this run
`);
      process.exit(0);
    }
  }
  return opts;
}

function run(cmd, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { cwd: rootDir, stdio: 'inherit', env: process.env });
    child.on('exit', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`${cmd} ${args.join(' ')} exited ${code}`));
    });
  });
}

async function main() {
  const opts = parseArgs(process.argv);

  if (opts.daemon) {
    await run('bash', ['scripts/run-animadex-collection-daemon.sh']);
    return;
  }

  if (!fs.existsSync(manifestPath)) {
    console.error('Missing manifest. Run: npm run build:animadex');
    process.exit(1);
  }

  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  let recipes = manifest.recipeFiles ?? [];

  if (opts.collection) {
    recipes = recipes.filter((r) => r.collectionId === opts.collection);
    if (!recipes.length) {
      console.error(`No recipes for collection: ${opts.collection}`);
      process.exit(1);
    }
  }

  console.log(`Populating AnimaDex mixed PFP collections — ${recipes.length} batch recipe(s), model: anima`);
  if (opts.dryRun) console.log('(dry-run)');

  let generated = 0;
  for (const [index, recipe] of recipes.entries()) {
    if (opts.limit > 0 && generated >= opts.limit) break;

    const batchLimit =
      opts.limitPerBatch > 0
        ? Math.min(opts.limitPerBatch, opts.limit > 0 ? opts.limit - generated : opts.limitPerBatch)
        : opts.limit > 0
          ? opts.limit - generated
          : 0;

    console.log(`\n=== [${index + 1}/${recipes.length}] ${recipe.collectionName} — ${recipe.id} (${recipe.jobCount} jobs) ===`);

    const args = ['tsx', 'scripts/generate-animadex-collection.mts', '--recipe', recipe.path];
    if (opts.dryRun) args.push('--dry-run');
    if (batchLimit > 0) args.push('--limit', String(batchLimit));

    await run('npx', args);
    if (batchLimit > 0) generated += batchLimit;
    else if (!opts.dryRun) generated += recipe.jobCount;
  }

  console.log('\nPopulate run finished.');
  if (!opts.dryRun) {
    console.log('For continuous background population: npm run populate:animadex -- --daemon');
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

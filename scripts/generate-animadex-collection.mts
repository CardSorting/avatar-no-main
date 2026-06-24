#!/usr/bin/env node
/**
 * Generate AnimaDex recipe×character×artist PFP portraits via Admin Generation API (anima).
 *
 * Prompts mix gacha collection recipe fields + Danbooru character + @artist style.
 *
 * Env:
 *   ADMIN_GENERATION_KEY — required (see ADMIN_GENERATION_API.md)
 *   ANIMADEX_RATE_LIMIT_MS — delay between jobs (default 2500)
 *
 * Usage:
 *   npx tsx scripts/generate-animadex-collection.mts --dry-run --limit 3
 *   npx tsx scripts/generate-animadex-collection.mts --collection mythic_beasts --limit 10
 *   npx tsx scripts/generate-animadex-collection.mts --next-missing
 */

import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const combinationsPath = path.join(root, 'collection/animadex/combinations.json');
const manifestPath = path.join(root, 'collection/animadex/manifest.json');
const mediaDir = path.join(root, 'collection/animadex/media');
const progressPath = path.join(root, '.tmp/animadex/generation-progress.json');

type Combo = {
  id: string;
  collectionId: string;
  collectionName: string;
  recipeId: string;
  variation: string;
  prompt: string;
  negativePrompt?: string;
  model: string;
  steps: number;
  cfg: number;
  scheduler: string;
  character: string;
  artist: string;
};

type Progress = {
  completed: string[];
  failed: Record<string, string>;
};

function loadEnv(): void {
  for (const file of [path.join(root, '.env'), path.join(root, '.env.local')]) {
    if (!fs.existsSync(file)) continue;
    for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eq = trimmed.indexOf('=');
      if (eq <= 0) continue;
      const key = trimmed.slice(0, eq).trim();
      let value = trimmed.slice(eq + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      if (!process.env[key]) process.env[key] = value;
    }
  }
}

function parseArgs(argv: string[]) {
  const opts = {
    dryRun: false,
    limit: 0,
    collection: '',
    recipe: '',
    next: 0,
    nextMissing: false,
    rateLimitMs: Number(process.env.ANIMADEX_RATE_LIMIT_MS) || 2500,
  };

  for (let i = 2; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--dry-run') opts.dryRun = true;
    else if (arg === '--limit') opts.limit = Number(argv[++i]);
    else if (arg === '--collection') opts.collection = argv[++i] ?? '';
    else if (arg === '--recipe') opts.recipe = argv[++i] ?? '';
    else if (arg === '--next') opts.next = Number(argv[++i]);
    else if (arg === '--next-missing') opts.nextMissing = true;
    else if (arg === '--rate-limit') opts.rateLimitMs = Number(argv[++i]);
    else if (arg === '--help') {
      console.log(`Usage: npx tsx scripts/generate-animadex-collection.mts [options]

Options:
  --dry-run              Print prompts without generating
  --limit N              Max jobs this run
  --next N               Generate next N pending combos
  --next-missing         Generate the next single pending combo (daemon mode)
  --collection ID        Filter by gacha category id (e.g. mythic_beasts, fae_sylvan)
  --recipe PATH          Load jobs from a recipe JSON file
  --rate-limit MS        Delay between admin API calls (default 2100)
`);
      process.exit(0);
    }
  }
  return opts;
}

function loadProgress(): Progress {
  if (!fs.existsSync(progressPath)) return { completed: [], failed: {} };
  try {
    const json = JSON.parse(fs.readFileSync(progressPath, 'utf8')) as Progress;
    return { completed: json.completed ?? [], failed: json.failed ?? {} };
  } catch {
    return { completed: [], failed: {} };
  }
}

function saveProgress(progress: Progress): void {
  fs.mkdirSync(path.dirname(progressPath), { recursive: true });
  fs.writeFileSync(progressPath, JSON.stringify(progress, null, 2));
}

function loadCombos(opts: ReturnType<typeof parseArgs>): Combo[] {
  if (opts.recipe) {
    const recipePath = path.isAbsolute(opts.recipe)
      ? opts.recipe
      : path.join(root, 'collection/animadex/recipes', opts.recipe);
    const recipe = JSON.parse(fs.readFileSync(recipePath, 'utf8')) as { jobs?: Combo[] };
    return recipe.jobs ?? [];
  }

  if (!fs.existsSync(combinationsPath)) {
    throw new Error(`Missing ${combinationsPath}. Run: node scripts/build-animadex-collections.mjs`);
  }
  return JSON.parse(fs.readFileSync(combinationsPath, 'utf8')) as Combo[];
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

function safeCollectionId(id: string): string {
  return String(id || 'unknown')
    .replace(/[<>:"/\\|?*]/g, '_')
    .replace(/\s+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '') || 'unknown';
}

function comboOutputPath(combo: Combo): string {
  const collectionDir = path.join(mediaDir, safeCollectionId(combo.collectionId));
  return path.join(collectionDir, `${combo.id}.webp`);
}

function countPending(combos: Combo[], completedSet: Set<string>): number {
  return combos.filter((c) => !completedSet.has(c.id) && !fs.existsSync(comboOutputPath(c))).length;
}

async function main(): Promise<void> {
  loadEnv();
  const opts = parseArgs(process.argv);
  const progress = loadProgress();
  const completedSet = new Set(progress.completed);

  let combos = loadCombos(opts).filter((c) => !completedSet.has(c.id));
  if (opts.collection) {
    combos = combos.filter((c) => c.collectionId === opts.collection);
  }
  combos = combos.filter((c) => !fs.existsSync(comboOutputPath(c)));

  const totalPending = combos.length;
  const take = opts.nextMissing ? 1 : opts.next || opts.limit || combos.length;
  combos = combos.slice(0, take);

  if (combos.length === 0) {
    console.log('No pending AnimaDex combinations to generate.');
    if (fs.existsSync(manifestPath)) {
      const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as {
        stats?: { combinations?: number };
      };
      console.log(`Catalog total: ${manifest.stats?.combinations ?? '?'} combinations`);
    }
    return;
  }

  console.log(`AnimaDex mixed PFP generation (model: anima)`);
  console.log(`  Pending this run: ${combos.length}`);
  console.log(`  remaining: ${totalPending}`);
  if (opts.collection) console.log(`  Gacha category: ${opts.collection}`);

  if (opts.dryRun) {
    for (const [i, combo] of combos.entries()) {
      console.log(`\n[${i + 1}/${combos.length}] ${combo.id}`);
      console.log(`  category: ${combo.collectionName} (${combo.collectionId})`);
      console.log(`  recipe: ${combo.recipeId} (${combo.variation})`);
      console.log(`  character: ${combo.character}  artist: ${combo.artist}`);
      console.log(`  prompt: ${combo.prompt}`);
    }
    return;
  }

  const { adminGenerationConfigured, generateAdminImage, downloadImageBytes } = await import(
    '../src/lib/generation/admin-generation.ts'
  );

  if (!adminGenerationConfigured()) {
    console.error('ADMIN_GENERATION_KEY is required. See ADMIN_GENERATION_API.md');
    process.exit(1);
  }

  fs.mkdirSync(mediaDir, { recursive: true });

  for (const [i, combo] of combos.entries()) {
    const outPath = comboOutputPath(combo);
    if (fs.existsSync(outPath)) {
      if (!completedSet.has(combo.id)) {
        progress.completed.push(combo.id);
        saveProgress(progress);
        completedSet.add(combo.id);
      }
      continue;
    }

    console.log(`\n[${i + 1}/${combos.length}] ${combo.id}`);
    console.log(`  category: ${combo.collectionName} (${combo.collectionId})`);
    console.log(`  recipe: ${combo.recipeId} (${combo.variation})`);
    console.log(`  character: ${combo.character}`);
    console.log(`  artist: ${combo.artist}`);

    const started = Date.now();
    let result = await generateAdminImage({
      prompt: combo.prompt,
      negativePrompt: combo.negativePrompt,
      modelId: 'anima',
      aspectRatio: '1:1',
      steps: combo.steps,
      cfg: combo.cfg,
      scheduler: combo.scheduler,
      idempotencyKey: `animadex_${combo.id}`,
      category: combo.collectionId,
    });

    let attempts = 0;
    while (!result.ok && result.error === 'rate_limited' && attempts < 5) {
      attempts += 1;
      const waitMs = opts.rateLimitMs * (attempts + 2);
      console.log(`  rate limited — retry ${attempts}/5 in ${(waitMs / 1000).toFixed(0)}s`);
      await sleep(waitMs);
      result = await generateAdminImage({
        prompt: combo.prompt,
        negativePrompt: combo.negativePrompt,
        modelId: 'anima',
        aspectRatio: '1:1',
        steps: combo.steps,
        cfg: combo.cfg,
        scheduler: combo.scheduler,
        idempotencyKey: `animadex_${combo.id}`,
        category: combo.collectionId,
      });
    }

    if (!result.ok) {
      console.error(`  FAIL: ${result.error}`);
      if (result.error !== 'rate_limited') {
        progress.failed[combo.id] = result.error;
      }
      saveProgress(progress);
      await sleep(opts.rateLimitMs * (result.error === 'rate_limited' ? 4 : 1));
      continue;
    }

    const downloaded = await downloadImageBytes(result.imageUrl);
    if (!downloaded.ok) {
      console.error(`  FAIL download: ${downloaded.error}`);
      progress.failed[combo.id] = downloaded.error;
      saveProgress(progress);
      await sleep(opts.rateLimitMs);
      continue;
    }
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, downloaded.body);
    progress.completed.push(combo.id);
    delete progress.failed[combo.id];
    saveProgress(progress);

    const elapsed = ((Date.now() - started) / 1000).toFixed(1);
    console.log(`  OK (${elapsed}s) → ${outPath}`);
    console.log(`  url: ${result.imageUrl}`);

    if (i < combos.length - 1) await sleep(opts.rateLimitMs);
  }

  const allCombos = loadCombos({ dryRun: false, limit: 0, collection: '', recipe: '', next: 0, nextMissing: false, rateLimitMs: opts.rateLimitMs });
  const remaining = countPending(allCombos, new Set(progress.completed));
  console.log(`\nDone. completed=${progress.completed.length} failed=${Object.keys(progress.failed).length} remaining=${remaining}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

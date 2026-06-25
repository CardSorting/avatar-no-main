#!/usr/bin/env node
/**
 * Generate AnimaDex recipe×character×artist PFP portraits.
 *
 * Two-stage pipeline (base-edit):
 *   1. Admin API (anima) — character + @artist base PFP, randomized composition per combo
 *   2. Gemini edit (OpenRouter) — apply recipe costume, accessories, VFX, and background
 *
 * Env:
 *   ADMIN_GENERATION_KEY — required for base stage
 *   OPENROUTER_API_KEY   — required for edit stage (or OPENROUTER_MOCK=1)
 *   ANIMADEX_RATE_LIMIT_MS — delay between combos (default 2500)
 *   ANIMADEX_EDIT_MODEL    — OpenRouter image model (default google/gemini-2.5-flash-image)
 *
 * Usage:
 *   npx tsx scripts/generate-animadex-collection.mts --dry-run --limit 3
 *   npx tsx scripts/generate-animadex-collection.mts --collection mythic_beasts --limit 10
 *   npx tsx scripts/generate-animadex-collection.mts --next-missing
 */

import fs from 'node:fs';
import path from 'node:path';
import { PROMPT_REVISION } from './animadex-catalog-lib.mjs';

const root = path.resolve(import.meta.dirname, '..');
const combinationsPath = path.join(root, 'collection/animadex/combinations.json');
const manifestPath = path.join(root, 'collection/animadex/manifest.json');
const mediaDir = path.join(root, 'collection/animadex/media');
const basesDir = path.join(root, 'collection/animadex/bases');
const progressPath = path.join(root, '.tmp/animadex/generation-progress.json');

type Combo = {
  id: string;
  collectionId: string;
  collectionName: string;
  recipeId: string;
  variation: string;
  pipeline?: string;
  basePrompt?: string;
  baseNegativePrompt?: string;
  baseModel?: string;
  baseSeed?: number;
  editPrompt?: string;
  editModel?: string;
  prompt: string;
  edit?: string;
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
  --rate-limit MS        Delay between combos (default 2500)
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

function comboBasePath(combo: Combo): string {
  const collectionDir = path.join(basesDir, safeCollectionId(combo.collectionId));
  return path.join(collectionDir, `${combo.id}.webp`);
}

function countPending(combos: Combo[], completedSet: Set<string>): number {
  return combos.filter((c) => !completedSet.has(c.id) && !fs.existsSync(comboOutputPath(c))).length;
}

function isBaseEditPipeline(combo: Combo): boolean {
  return combo.pipeline === 'base-edit' || Boolean(combo.editPrompt && combo.basePrompt);
}

function resolveBasePrompt(combo: Combo): string {
  return combo.basePrompt ?? combo.prompt;
}

function resolveEditPrompt(combo: Combo): string {
  return combo.editPrompt ?? combo.edit ?? '';
}

function displayUrl(url: string): string {
  if (url.startsWith('data:')) return '(inline image data)';
  return url;
}

function localImageDataUrl(filePath: string): string {
  const buf = fs.readFileSync(filePath);
  const ext = path.extname(filePath).toLowerCase();
  const mime =
    ext === '.png' ? 'image/png' : ext === '.jpg' || ext === '.jpeg' ? 'image/jpeg' : 'image/webp';
  return `data:${mime};base64,${buf.toString('base64')}`;
}

async function generateWithRetry<T extends { ok: boolean; error?: string }>(
  fn: () => Promise<T>,
  label: string,
  rateLimitMs: number,
): Promise<T> {
  let result = await fn();
  let attempts = 0;
  while (!result.ok && result.error === 'rate_limited' && attempts < 5) {
    attempts += 1;
    const waitMs = rateLimitMs * (attempts + 2);
    console.log(`  ${label} rate limited — retry ${attempts}/5 in ${(waitMs / 1000).toFixed(0)}s`);
    await sleep(waitMs);
    result = await fn();
  }
  return result;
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

  console.log(`AnimaDex PFP generation (pipeline: base-edit)`);
  console.log(`  Pending this run: ${combos.length}`);
  console.log(`  remaining: ${totalPending}`);
  if (opts.collection) console.log(`  Gacha category: ${opts.collection}`);

  if (opts.dryRun) {
    for (const [i, combo] of combos.entries()) {
      console.log(`\n[${i + 1}/${combos.length}] ${combo.id}`);
      console.log(`  category: ${combo.collectionName} (${combo.collectionId})`);
      console.log(`  recipe: ${combo.recipeId} (${combo.variation})`);
      console.log(`  character: ${combo.character}  artist: ${combo.artist}`);
      console.log(`  base seed: ${combo.baseSeed ?? '—'}`);
      console.log(`  [BASE anima] ${resolveBasePrompt(combo)}`);
      if (isBaseEditPipeline(combo)) {
        console.log(`  [EDIT ${combo.editModel ?? 'gemini'}] ${resolveEditPrompt(combo)}`);
      }
    }
    return;
  }

  const { adminGenerationConfigured, downloadImageBytes } = await import(
    '../src/lib/generation/admin-generation.ts'
  );
  const { executeCollectionBaseRender, executeValidatedImageEdit } = await import(
    '../src/lib/generation/script-gateway.ts'
  );

  if (!adminGenerationConfigured()) {
    console.error('ADMIN_GENERATION_KEY is required for base stage. See ADMIN_GENERATION_API.md');
    process.exit(1);
  }

  const hasOpenRouter =
    Boolean(process.env.OPENROUTER_API_KEY || process.env.VITE_OPENROUTER_API_KEY) ||
    process.env.OPENROUTER_MOCK === '1';

  fs.mkdirSync(mediaDir, { recursive: true });
  fs.mkdirSync(basesDir, { recursive: true });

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
    const useBaseEdit = isBaseEditPipeline(combo);

    if (useBaseEdit && !hasOpenRouter) {
      console.error('  FAIL: OPENROUTER_API_KEY required for recipe edit stage');
      progress.failed[combo.id] = 'missing_openrouter_key';
      saveProgress(progress);
      continue;
    }

    const basePath = comboBasePath(combo);
    let baseReferenceUrl: string | null = null;

    if (fs.existsSync(basePath)) {
      console.log(`  base: reuse cached ${basePath}`);
      baseReferenceUrl = localImageDataUrl(basePath);
    } else {
      const baseSeeds = [
        combo.baseSeed,
        combo.baseSeed != null ? combo.baseSeed + 1 : undefined,
        combo.baseSeed != null ? combo.baseSeed + 2 : undefined,
      ].filter((s): s is number => typeof s === 'number');

      let baseOk = false;
      for (const [attempt, seed] of baseSeeds.entries()) {
        const baseModel = combo.baseModel ?? combo.model ?? 'wai-illustrious';
        console.log(`  base: ${baseModel} (seed ${seed}${attempt > 0 ? `, retry ${attempt}` : ''})`);
        const baseResult = await generateWithRetry(
          () =>
            executeCollectionBaseRender({
              prompt: resolveBasePrompt(combo),
              negativePrompt: combo.baseNegativePrompt ?? combo.negativePrompt,
              modelId: baseModel,
              aspectRatio: '1:1',
              seed,
              idempotencyKey: `animadex_${combo.id}_base_${PROMPT_REVISION}_s${seed}`,
              category: combo.collectionId,
            }),
          'base',
          opts.rateLimitMs,
        );

        if (!baseResult.ok) {
          if (attempt === baseSeeds.length - 1) {
            console.error(`  FAIL base: ${baseResult.error}`);
            if (baseResult.error !== 'rate_limited') {
              progress.failed[combo.id] = `base:${baseResult.error}`;
            }
            saveProgress(progress);
            await sleep(opts.rateLimitMs * (baseResult.error === 'rate_limited' ? 4 : 1));
          }
          continue;
        }

        const baseDownload = await downloadImageBytes(baseResult.imageUrl);
        if (!baseDownload.ok) {
          if (attempt === baseSeeds.length - 1) {
            console.error(`  FAIL base download: ${baseDownload.error}`);
            progress.failed[combo.id] = `base_download:${baseDownload.error}`;
            saveProgress(progress);
            await sleep(opts.rateLimitMs);
          }
          continue;
        }

        fs.mkdirSync(path.dirname(basePath), { recursive: true });
        fs.writeFileSync(basePath, baseDownload.body);
        baseReferenceUrl = baseResult.imageUrl;
        console.log(`  base OK → ${basePath}`);
        baseOk = true;
        await sleep(opts.rateLimitMs);
        break;
      }

      if (!baseOk) continue;
    }

    let finalImageUrl: string;

    if (useBaseEdit) {
      const editPrompt = resolveEditPrompt(combo);
      if (!editPrompt) {
        console.error('  FAIL: missing edit prompt');
        progress.failed[combo.id] = 'missing_edit_prompt';
        saveProgress(progress);
        continue;
      }

      console.log(`  edit: ${combo.editModel ?? 'google/gemini-2.5-flash-image'}`);
      const editResult = await executeValidatedImageEdit({
        prompt: editPrompt,
        model: combo.editModel,
        referenceImage: baseReferenceUrl ?? localImageDataUrl(basePath),
        generationMode: 'image_to_image',
      });

      if (!editResult.ok) {
        console.error(`  FAIL edit: ${editResult.error}`);
        progress.failed[combo.id] = `edit:${editResult.error}`;
        saveProgress(progress);
        await sleep(opts.rateLimitMs);
        continue;
      }

      finalImageUrl = editResult.imageUrl;
    } else {
      finalImageUrl = baseReferenceUrl!;
    }

    const downloaded = await downloadImageBytes(finalImageUrl);
    if (!downloaded.ok) {
      console.error(`  FAIL final download: ${downloaded.error}`);
      progress.failed[combo.id] = `download:${downloaded.error}`;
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
    console.log(`  url: ${displayUrl(finalImageUrl)}`);

    if (i < combos.length - 1) await sleep(opts.rateLimitMs);
  }

  const allCombos = loadCombos({
    dryRun: false,
    limit: 0,
    collection: '',
    recipe: '',
    next: 0,
    nextMissing: false,
    rateLimitMs: opts.rateLimitMs,
  });
  const remaining = countPending(allCombos, new Set(progress.completed));
  console.log(
    `\nDone. completed=${progress.completed.length} failed=${Object.keys(progress.failed).length} remaining=${remaining}`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

#!/usr/bin/env node
/**
 * Creates parent-anchored collection batch(es) via POST /api/batches.
 *
 * Syncs gacha catalog recipes first (base-edit prompts + metadata), then expands
 * each category into a programmatic batch: anima base → Gemini recipe edits.
 *
 * Env:
 *   COLLECTION_CATEGORY — category id, or "all" for one batch per category (default: first category)
 *   COLLECTION_BASE_MODEL — admin base model (default: anima)
 *   SKIP_SYNC_GACHA=1 — skip npm run sync:gacha prep step
 */

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildSpecs,
  estimateCollectionBatchJobs,
  listCategories,
  loadRecipes,
  maxEditsInAnyTier,
  recipesPath,
} from './collection-recipes-lib.mjs';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return;
  for (const line of fs.readFileSync(filePath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const i = trimmed.indexOf('=');
    if (i <= 0) continue;
    const key = trimmed.slice(0, i).trim();
    let value = trimmed.slice(i + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!process.env[key]) process.env[key] = value;
  }
}

loadEnvFile(path.join(rootDir, '.env'));
loadEnvFile(path.join(rootDir, '.env.local'));

function apiBase() {
  const raw = process.env.BATCH_API_URL || 'http://localhost:4000/api';
  try {
    const parsed = new URL(raw);
    if (parsed.pathname.endsWith('/api/avatar')) return `${parsed.origin}/api`;
    if (parsed.pathname.endsWith('/api')) return `${parsed.origin}${parsed.pathname}`;
    return `${parsed.origin}/api`;
  } catch {
    return 'http://localhost:4000/api';
  }
}

function resolveCategoryId(recipes) {
  const requested = process.env.COLLECTION_CATEGORY;
  if (requested) return requested;

  const categories = listCategories(recipes);
  if (categories.length > 0) return categories[0].id;
  return null;
}

function syncGachaCatalog() {
  if (process.env.SKIP_SYNC_GACHA === '1') {
    console.log('Skipping sync:gacha (SKIP_SYNC_GACHA=1)');
    return;
  }
  console.log('Syncing gacha catalog (base-edit recipes → collection/gacha/)...');
  const result = spawnSync('npm', ['run', 'sync:gacha'], {
    cwd: rootDir,
    stdio: 'inherit',
    env: process.env,
  });
  if (result.status !== 0) {
    console.error('sync:gacha failed — fix errors above or set SKIP_SYNC_GACHA=1 to bypass');
    process.exit(result.status ?? 1);
  }
}

function buildPayload() {
  const recipes = loadRecipes(recipesPath);
  const categoryId = resolveCategoryId(recipes);
  const specs = buildSpecs(recipes, { categoryId: categoryId || undefined });

  if (specs.length === 0) {
    throw new Error('No collection specs found in scripts/collection-recipes.json');
  }

  return { jobs: specs, categoryId };
}

async function validateExpansion(spec) {
  const { expand } = await import('../src/lib/batches/orchestration/programmatic.ts');
  const { batchLimits } = await import('../src/lib/batches/orchestration/model.ts');
  const limits = batchLimits();
  const estimated = estimateCollectionBatchJobs(spec);
  const peakTierEdits = maxEditsInAnyTier(spec);

  console.log(`  estimated jobs: ${estimated} (limits: ${limits.maxJobsPerBatch} per batch)`);
  console.log(`  peak tier width: ${peakTierEdits} edits (limit: ${limits.maxEditsPerTier})`);

  if (estimated > limits.maxJobsPerBatch) {
    console.error(
      `Batch too large (${estimated} jobs). Raise BATCH_MAX_JOBS_PER_BATCH (currently ${limits.maxJobsPerBatch}).`,
    );
    process.exit(1);
  }
  if (peakTierEdits > limits.maxEditsPerTier) {
    console.error(
      `Tier too wide (${peakTierEdits} edits). Raise BATCH_MAX_EDITS_PER_TIER (currently ${limits.maxEditsPerTier}).`,
    );
    process.exit(1);
  }

  const expanded = expand(spec, {
    maxJobs: limits.maxJobsPerBatch,
    maxEditsPerTier: limits.maxEditsPerTier,
    maxCollectionTiers: limits.maxCollectionTiers,
    maxPromptChars: limits.maxPromptChars,
  });

  if (!expanded.ok) {
    console.error(`Program expansion failed: ${expanded.error}`);
    process.exit(1);
  }

  const actual = expanded.specs.reduce((sum, s) => sum + 1 + s.styleEdits.length, 0);
  console.log(`  expansion ok: ${actual} jobs (${expanded.specs.length} base render(s))`);
}

async function createBatch(spec, index, total) {
  const url = `${apiBase()}/batches`;
  const idempotencyKey =
    process.env.IDEMPOTENCY_KEY ||
    `collection-${spec.category || 'default'}-${Date.now()}-${index}`;

  const label = spec.categoryName || spec.category || `batch-${index + 1}`;
  console.log(`\nPOST ${url} [${index + 1}/${total}] ${label}`);
  console.log('  strategy:', spec.promptStrategy || 'base_edit_character_then_recipe');
  console.log('  base model:', spec.baseModel || 'flux-2-klein-9b');
  console.log('  edit model:', spec.editModel || 'google/gemini-2.5-flash-image');

  await validateExpansion(spec);

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Idempotency-Key': idempotencyKey,
    },
    body: JSON.stringify({ program: spec }),
  });

  const text = await response.text();
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    body = { raw: text };
  }

  if (!response.ok) {
    console.error(`Failed (${response.status}) for ${label}:`, body);
    process.exit(1);
  }

  const batch = body.batch ?? body;
  const batchId = batch.id ?? body.id;
  const collectionId = batch.jobs?.[0]?.collectionId ?? body.jobs?.[0]?.collectionId;

  console.log(`Collection batch created (${response.status}): ${label}`);
  if (batchId) {
    console.log(`  batch id: ${batchId}`);
    console.log(`  poll: GET ${apiBase()}/batches/${batchId}`);
  }
  if (collectionId) {
    console.log(`  collectionId: ${collectionId}`);
  }
}

syncGachaCatalog();

const { jobs, categoryId } = buildPayload();

if (categoryId === 'all') {
  console.log(`\nCreating ${jobs.length} category collection batches...`);
} else {
  console.log(`\nCreating collection batch for category: ${categoryId}`);
}

for (const [index, spec] of jobs.entries()) {
  await createBatch(spec, index, jobs.length);
}

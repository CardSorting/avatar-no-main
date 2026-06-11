#!/usr/bin/env node
/**
 * Creates parent-anchored collection batch(es) via POST /api/batches.
 *
 * Env:
 *   COLLECTION_CATEGORY — category id, or "all" for one batch per category (default: first category)
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildSpecs,
  listCategories,
  loadRecipes,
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

function buildPayload() {
  const recipes = loadRecipes(recipesPath);
  const categoryId = resolveCategoryId(recipes);
  const specs = buildSpecs(recipes, { categoryId: categoryId || undefined });

  if (specs.length === 0) {
    throw new Error('No collection specs found in scripts/collection-recipes.json');
  }

  return { jobs: specs, categoryId };
}

async function createBatch(spec, index, total) {
  const url = `${apiBase()}/batches`;
  const idempotencyKey =
    process.env.IDEMPOTENCY_KEY ||
    `collection-${spec.category || 'default'}-${Date.now()}-${index}`;

  const label = spec.categoryName || spec.category || `batch-${index + 1}`;
  console.log(`\nPOST ${url} [${index + 1}/${total}] ${label}`);

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Idempotency-Key': idempotencyKey,
    },
    body: JSON.stringify({ jobs: [spec] }),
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

  const batchId = body.id;
  const collectionId = body.jobs?.[0]?.collectionId ?? body.sampleJobs?.[0]?.collectionId;

  console.log(`Collection batch created (202 Accepted): ${label}`);
  console.log(JSON.stringify(body, null, 2));

  if (batchId) {
    console.log(`Poll: GET ${apiBase()}/batches/${batchId}`);
  }
  if (collectionId) {
    console.log(`Shared collectionId: ${collectionId}`);
  }
}

const { jobs, categoryId } = buildPayload();

if (categoryId === 'all') {
  console.log(`Creating ${jobs.length} category collection batches...`);
} else {
  console.log(`Creating collection batch for category: ${categoryId}`);
}

for (const [index, spec] of jobs.entries()) {
  await createBatch(spec, index, jobs.length);
}

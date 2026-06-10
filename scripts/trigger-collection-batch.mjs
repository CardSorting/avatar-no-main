#!/usr/bin/env node
/**
 * Creates a parent-anchored collection batch via POST /api/batches.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const recipesPath = path.join(rootDir, 'scripts/collection-recipes.json');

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

function section(label, value) {
  if (!value) return null;
  if (typeof value.description === 'string') return `${label}: ${value.description}`;
  const parts = Object.values(value).flatMap((entry) => {
    if (typeof entry === 'string') return [entry];
    if (entry && typeof entry.description === 'string') return [entry.description];
    return [];
  });
  return parts.length ? `${label}: ${parts.join(', ')}` : null;
}

function recipeToPrompt(id, recipe) {
  return [
    `Transform this portrait into ${id} PFP style. Preserve face identity, bone structure, and pose from the base image.`,
    section('Background', recipe.background),
    section('Costume', recipe.costume_visible_region_only),
    section('Accessories', recipe.accessories),
    section('VFX', recipe.vfx_sfx),
    section('Additional elements', recipe.additional_elements),
    section('Facial expression', recipe.facial_expression),
  ]
    .filter(Boolean)
    .join(' ');
}

function buildSpec() {
  if (fs.existsSync(recipesPath)) {
    const recipes = JSON.parse(fs.readFileSync(recipesPath, 'utf8'));
    return {
      prompt:
        process.env.COLLECTION_BASE_PROMPT ||
        recipes.basePrompt ||
        'A close-up portrait of a futuristic cyberpunk character, neon lighting, detailed digital art style',
      model: process.env.BATCH_MODEL || recipes.model || 'google/gemini-2.5-flash-image',
      styleEdits: (recipes.styleEdits || []).map(({ id, prompt, recipe }) => ({
        id,
        prompt: prompt || recipeToPrompt(id, recipe),
      })),
    };
  }

  return {
    prompt:
      process.env.COLLECTION_BASE_PROMPT ||
      'A close-up portrait of a futuristic cyberpunk character, neon lighting, detailed digital art style',
    model: process.env.BATCH_MODEL || 'google/gemini-2.5-flash-image',
    styleEdits: [],
  };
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

const payload = { jobs: [buildSpec()] };
const url = `${apiBase()}/batches`;
const idempotencyKey = process.env.IDEMPOTENCY_KEY || `collection-${Date.now()}`;

console.log(`POST ${url}`);

const response = await fetch(url, {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'Idempotency-Key': idempotencyKey,
  },
  body: JSON.stringify(payload),
});

const text = await response.text();
let body;
try {
  body = JSON.parse(text);
} catch {
  body = { raw: text };
}

if (!response.ok) {
  console.error(`Failed (${response.status}):`, body);
  process.exit(1);
}

const batchId = body.id;
const collectionId = body.jobs?.[0]?.collectionId ?? body.sampleJobs?.[0]?.collectionId;

console.log('\nCollection batch created (202 Accepted):');
console.log(JSON.stringify(body, null, 2));

if (batchId) {
  console.log(`\nPoll: GET ${apiBase()}/batches/${batchId}`);
}
if (collectionId) {
  console.log(`Shared collectionId: ${collectionId}`);
}

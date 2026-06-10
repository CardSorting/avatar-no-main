#!/usr/bin/env node
/**
 * Creates a parent-anchored collection batch via POST /api/batches.
 *
 * Usage:
 *   AVATAR_API_KEY=your-key node scripts/trigger-collection-batch.mjs
 *   BATCH_API_URL=http://localhost:4000/api node scripts/trigger-collection-batch.mjs
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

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

const apiKey = process.env.AVATAR_API_KEY;
if (!apiKey) {
  console.error('AVATAR_API_KEY is required');
  process.exit(1);
}

const model = process.env.BATCH_MODEL || 'google/gemini-2.5-flash-image';

const payload = {
  jobs: [
    {
      prompt: process.env.COLLECTION_BASE_PROMPT || 'Studio portrait of a cyberpunk street vendor, cinematic lighting',
      model,
      styleEdits: [
        {
          id: 'neon_rim',
          prompt: process.env.STYLE_EDIT_1 || 'neon cyberpunk rim lighting, preserve face and pose',
        },
        {
          id: 'clay_texture',
          prompt: process.env.STYLE_EDIT_2 || 'soft pastel clay material, preserve identity',
        },
      ],
    },
  ],
};

const url = `${apiBase()}/batches`;
const idempotencyKey = process.env.IDEMPOTENCY_KEY || `collection-${Date.now()}`;

console.log(`POST ${url}`);

const response = await fetch(url, {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${apiKey}`,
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

#!/usr/bin/env node
/**
 * Creates a parent-anchored collection batch via POST /api/batches.
 *
 * Backend assigns collection_<baseJobId> to the base job and all styleEdits.
 *
 * Usage:
 *   node scripts/trigger-collection-batch.mjs
 *   FIREBASE_ID_TOKEN="<real id token>" node scripts/trigger-collection-batch.mjs
 *   BATCH_API_URL=http://localhost:4000/api FIREBASE_UID=my-uid node scripts/trigger-collection-batch.mjs
 *
 * Local dev: start the backend with signature verification off (npm run dev does this
 * when VERIFY_FIREBASE_SIGNATURE=false in .env), then run this script without a token.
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
  const raw =
    process.env.BATCH_API_URL ||
    (process.env.USE_LOCAL_BATCH_API === '1' ? 'http://localhost:4000/api' : null) ||
    process.env.NEXT_PUBLIC_AVATAR_API_URL ||
    'http://localhost:4000/api';
  try {
    const parsed = new URL(raw);
    if (parsed.pathname.endsWith('/api/avatar')) return `${parsed.origin}/api`;
    if (parsed.pathname.endsWith('/api')) return `${parsed.origin}${parsed.pathname}`;
    return `${parsed.origin}/api`;
  } catch {
    return 'http://localhost:4000/api';
  }
}

function base64UrlJson(value) {
  return Buffer.from(JSON.stringify(value))
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

/** Unsigned dev token (works when VERIFY_FIREBASE_SIGNATURE=false). */
function devFirebaseToken(uid, projectId) {
  const now = Math.floor(Date.now() / 1000);
  const claims = {
    sub: uid,
    exp: now + 3600,
    iat: now,
    auth_time: now,
    iss: `https://securetoken.google.com/${projectId}`,
    aud: projectId,
    email_verified: true,
  };
  return `header.${base64UrlJson(claims)}.sig`;
}

const projectId = process.env.FIREBASE_PROJECT_ID || process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || 'shopmore-1e34b';
const uid = process.env.FIREBASE_UID || 'collection-trigger-dev';
const token = process.env.FIREBASE_ID_TOKEN?.trim() || devFirebaseToken(uid, projectId);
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
console.log(`uid=${uid} (use FIREBASE_ID_TOKEN for production)`);

const response = await fetch(url, {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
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

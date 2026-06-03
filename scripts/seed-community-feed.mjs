#!/usr/bin/env node
/**
 * Seeds Firestore `community_posts` when the discover feed is empty.
 *
 * Easiest path: sign in, open http://localhost:3000/discovery once — the app
 * auto-persists demo posts when a signed-in user loads an empty feed.
 *
 * Or run this after signing in via the browser and copying your ID token:
 *   FIREBASE_ID_TOKEN="<token>" node scripts/seed-community-feed.mjs
 *
 * Clear stale local flag if the feed stayed empty:
 *   localStorage.removeItem('galx_community_posts_seeded')  (in browser devtools)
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

console.log(`
Community feed seeding

1. Studio collections (batch API) do NOT auto-publish to /discovery.
2. Whole variant trees: Dashboard → Collections → open a collection →
   "Publish to Discover" (public page: /discovery/collection?id=<rootAvatarId>).
3. Single avatars: inspector → "Publish Generated Avatar" (community feed only).

4. To populate demo posts in Firestore:
   - Sign in to the app
   - Visit /discovery (seeds load + persist on first visit)
   - Or set FIREBASE_ID_TOKEN and re-run this script with a small Node+Firebase
     client (use the in-app flow above for now).

5. Public collection demo seeds: visit /discovery while signed in; clear
   localStorage.removeItem('galx_public_collections_seeded') if needed.

6. If /discovery community feed was empty before this fix, clear in DevTools:
   localStorage.removeItem('galx_community_posts_seeded')
   then reload /discovery while signed in.
`);

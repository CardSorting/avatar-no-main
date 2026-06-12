#!/usr/bin/env node
/**
 * Assign mystery silhouettes to collections without custom portrait art.
 *
 * Replaces portraits that match cipher_nine, a mystery template, or any portrait
 * hash shared by multiple collections (bulk placeholder copies).
 *
 * Run: python3 scripts/generate-mystery-placeholders.py
 *      node scripts/apply-mystery-placeholders.mjs
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { listMysteryPlaceholders, mysteryPlaceholderFor } from './mystery-placeholders.mjs';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mediaDir = path.join(rootDir, 'backend/priv/gacha/media');
const cipherPortrait = path.join(mediaDir, 'cipher_nine.png');

function fileMd5(filePath) {
  const data = fs.readFileSync(filePath);
  return crypto.createHash('md5').update(data).digest('hex');
}

function portraitHashes(mediaDir) {
  const hashes = new Map();

  for (const entry of fs.readdirSync(mediaDir)) {
    if (!entry.endsWith('.png')) continue;
    const target = path.join(mediaDir, entry);
    const md5 = fileMd5(target);
    hashes.set(md5, (hashes.get(md5) || 0) + 1);
  }

  return hashes;
}

function placeholderMd5Set(mediaDir) {
  const hashes = new Set(listMysteryPlaceholders(mediaDir).map(fileMd5));
  if (fs.existsSync(cipherPortrait)) {
    hashes.add(fileMd5(cipherPortrait));
  }

  for (const [md5, count] of portraitHashes(mediaDir)) {
    if (count >= 2) {
      hashes.add(md5);
    }
  }

  return hashes;
}

function main() {
  const placeholderMd5s = placeholderMd5Set(mediaDir);
  let replaced = 0;
  let skipped = 0;

  for (const entry of fs.readdirSync(mediaDir)) {
    if (!entry.endsWith('.png')) continue;

    const characterId = entry.slice(0, -4);
    if (characterId === 'cipher_nine') {
      skipped += 1;
      continue;
    }

    const target = path.join(mediaDir, entry);
    if (!placeholderMd5s.has(fileMd5(target))) {
      skipped += 1;
      continue;
    }

    fs.copyFileSync(mysteryPlaceholderFor(characterId, mediaDir), target);
    replaced += 1;
  }

  console.log(`Updated ${replaced} placeholder portraits with mystery silhouettes.`);
  console.log(`Skipped ${skipped} portraits (custom art or cipher_nine).`);
}

main();

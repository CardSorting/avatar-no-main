#!/usr/bin/env node
/**
 * Import popular characters and artists from the Laxhar/noob-wiki HuggingFace dump
 * (same source AnimaDex documents). Much faster than per-row Danbooru API calls.
 *
 * Env:
 *   ANIMADEX_CHAR_LIMIT    — target characters (default 5000)
 *   ANIMADEX_ARTIST_LIMIT  — target artists (default 5000)
 *   ANIMADEX_MIN_CHAR_POSTS — min post count for characters (default 100)
 *   ANIMADEX_MIN_ARTIST_POSTS — min post count for artists (default 20)
 *
 * Usage:
 *   node scripts/import-animadex-bulk-catalog.mjs
 *   node scripts/import-animadex-bulk-catalog.mjs --characters 5000 --artists 5000
 *   node scripts/import-animadex-bulk-catalog.mjs --use-cache
 */

import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import {
  dataDir,
  danbooruUrl,
  displayTrigger,
  ensureAnimadexDirs,
  normalizeArtistRow,
  normalizeCharacterRow,
  parseCsv,
  sanitizeTags,
  writeCsv,
} from './animadex-catalog-lib.mjs';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const bulkDir = path.join(rootDir, '.tmp/animadex/bulk');

const HF_BASE = 'https://huggingface.co/datasets/Laxhar/noob-wiki/resolve/main';
const HF_FILES = {
  characters: 'danbooru_character.csv',
  artists: 'danbooru_artist.csv',
};

/** Meta / non-artist tags that rank highly on Danbooru but are not illustrators. */
const ARTIST_BLOCKLIST = new Set([
  'banned_artist',
  'unknown_artist',
  'conditional_dnp',
  'paid_reward_available',
  'commentary_request',
  'translation_request',
  'tagme',
  'check_commentary',
  'check_source',
  'bad_id',
  'bad_link',
  'bad_name',
  'bad_twitter_id',
  'artist_request',
  'character_request',
  'copyright_request',
  'metadata_request',
  'image_sample',
  'sample',
  'photoshop_(medium)',
  'traditional_media',
  '3d_(medium)',
]);

const CHARACTER_BLOCKLIST = new Set([
  'no_humans',
  'multiple_girls',
  'multiple_boys',
]);

function parseArgs(argv) {
  const opts = {
    characters: Number(process.env.ANIMADEX_CHAR_LIMIT) || 5000,
    artists: Number(process.env.ANIMADEX_ARTIST_LIMIT) || 5000,
    minCharPosts: Number(process.env.ANIMADEX_MIN_CHAR_POSTS) || 100,
    minArtistPosts: Number(process.env.ANIMADEX_MIN_ARTIST_POSTS) || 20,
    useCache: false,
    forceDownload: false,
  };

  for (let i = 2; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--characters') opts.characters = Number(argv[++i]);
    else if (arg === '--artists') opts.artists = Number(argv[++i]);
    else if (arg === '--min-char-posts') opts.minCharPosts = Number(argv[++i]);
    else if (arg === '--min-artist-posts') opts.minArtistPosts = Number(argv[++i]);
    else if (arg === '--use-cache') opts.useCache = true;
    else if (arg === '--force-download') opts.forceDownload = true;
    else if (arg === '--help') {
      console.log(`Usage: node scripts/import-animadex-bulk-catalog.mjs [options]

Imports top popular rows from Laxhar/noob-wiki (HuggingFace) into collection/animadex/data/.

Options:
  --characters N         Target character rows (default 5000)
  --artists N            Target artist rows (default 5000)
  --min-char-posts N     Minimum Danbooru post_count for characters (default 100)
  --min-artist-posts N   Minimum Danbooru post_count for artists (default 20)
  --use-cache            Skip download if cached bulk CSVs exist
  --force-download       Re-download HF CSVs even if cached
`);
      process.exit(0);
    }
  }
  return opts;
}

async function downloadFile(name, dest, force) {
  if (!force && fs.existsSync(dest)) {
    const stat = fs.statSync(dest);
    if (stat.size > 1_000_000) {
      console.log(`  cache hit: ${path.basename(dest)} (${(stat.size / 1_048_576).toFixed(1)} MB)`);
      return;
    }
  }

  const url = `${HF_BASE}/${name}`;
  console.log(`  downloading ${name}...`);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to download ${url}: ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  const tmp = `${dest}.part`;
  fs.writeFileSync(tmp, buf);
  fs.renameSync(tmp, dest);
  console.log(`  saved ${path.basename(dest)} (${(buf.length / 1_048_576).toFixed(1)} MB)`);
}

function isBlockedArtist(slug) {
  if (!slug) return true;
  if (ARTIST_BLOCKLIST.has(slug)) return true;
  if (slug.endsWith('_(medium)')) return true;
  if (slug.includes('request')) return true;
  return false;
}

function isBlockedCharacter(slug) {
  if (!slug) return true;
  if (CHARACTER_BLOCKLIST.has(slug)) return true;
  return false;
}

function selectTopCharacters(rows, limit, minPosts) {
  const eligible = rows
    .map((row) => normalizeCharacterRow({
      character: row.character,
      copyright: row.copyright || 'original',
      trigger: row.trigger,
      core_tags: sanitizeTags(row.core_tags || ''),
      count: row.count ?? row.solo_count ?? 0,
      url: row.url,
    }))
    .filter((row) => row.character && !isBlockedCharacter(row.character))
    .filter((row) => (row.count || 0) >= minPosts)
    .filter((row) => row.copyright && row.copyright !== 'original')
    .sort((a, b) => (b.count || 0) - (a.count || 0));

  const seen = new Set();
  const picked = [];
  for (const row of eligible) {
    if (seen.has(row.character)) continue;
    seen.add(row.character);
    if (!row.trigger) row.trigger = displayTrigger(row.character, row.copyright);
    if (!row.url) row.url = danbooruUrl(row.character);
    picked.push(row);
    if (picked.length >= limit) break;
  }
  return picked;
}

function selectTopArtists(rows, limit, minPosts) {
  const eligible = rows
    .map((row) => normalizeArtistRow({
      artist: row.artist,
      trigger: row.trigger,
      count: row.count ?? 0,
      url: row.url,
    }))
    .filter((row) => row.artist && !isBlockedArtist(row.artist))
    .filter((row) => (row.count || 0) >= minPosts)
    .sort((a, b) => (b.count || 0) - (a.count || 0));

  const seen = new Set();
  const picked = [];
  for (const row of eligible) {
    if (seen.has(row.artist)) continue;
    seen.add(row.artist);
    if (!row.url) row.url = danbooruUrl(row.artist);
    picked.push(row);
    if (picked.length >= limit) break;
  }
  return picked;
}

function summarizeCopyrights(characters, topN = 12) {
  const counts = new Map();
  for (const row of characters) {
    counts.set(row.copyright, (counts.get(row.copyright) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, topN);
}

function writeCatalogMeta(characters, artists, opts) {
  const metaPath = path.join(dataDir, 'catalog-meta.json');
  const payload = {
    source: 'Laxhar/noob-wiki (HuggingFace)',
    importedAt: new Date().toISOString(),
    targets: { characters: opts.characters, artists: opts.artists },
    filters: {
      minCharPosts: opts.minCharPosts,
      minArtistPosts: opts.minArtistPosts,
    },
    counts: { characters: characters.length, artists: artists.length },
    topCopyrights: summarizeCopyrights(characters),
    topArtists: artists.slice(0, 12).map((a) => ({ artist: a.artist, count: a.count })),
    checksums: {
      characters: fileChecksum(path.join(dataDir, 'characters.csv')),
      artists: fileChecksum(path.join(dataDir, 'artists.csv')),
    },
  };
  fs.writeFileSync(metaPath, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
  return metaPath;
}

function fileChecksum(filePath) {
  if (!fs.existsSync(filePath)) return null;
  return createHash('sha256').update(fs.readFileSync(filePath)).digest('hex').slice(0, 16);
}

async function main() {
  const opts = parseArgs(process.argv);
  ensureAnimadexDirs();
  fs.mkdirSync(bulkDir, { recursive: true });

  const charBulkPath = path.join(bulkDir, HF_FILES.characters);
  const artistBulkPath = path.join(bulkDir, HF_FILES.artists);

  console.log(`AnimaDex bulk import — target ${opts.characters} characters, ${opts.artists} artists`);
  console.log(`Source: ${HF_BASE}`);

  if (!opts.useCache || opts.forceDownload) {
    await downloadFile(HF_FILES.characters, charBulkPath, opts.forceDownload);
    await downloadFile(HF_FILES.artists, artistBulkPath, opts.forceDownload);
  } else {
    if (!fs.existsSync(charBulkPath) || !fs.existsSync(artistBulkPath)) {
      console.error('Cache missing. Run without --use-cache or download first.');
      process.exit(1);
    }
    console.log('Using cached bulk CSVs');
  }

  console.log('\nParsing bulk character CSV...');
  const t0 = Date.now();
  const rawCharacters = parseCsv(fs.readFileSync(charBulkPath, 'utf8'));
  console.log(`  ${rawCharacters.length.toLocaleString()} rows in ${((Date.now() - t0) / 1000).toFixed(1)}s`);

  console.log('Parsing bulk artist CSV...');
  const t1 = Date.now();
  const rawArtists = parseCsv(fs.readFileSync(artistBulkPath, 'utf8'));
  console.log(`  ${rawArtists.length.toLocaleString()} rows in ${((Date.now() - t1) / 1000).toFixed(1)}s`);

  console.log('\nSelecting top popular entries...');
  const characters = selectTopCharacters(rawCharacters, opts.characters, opts.minCharPosts);
  const artists = selectTopArtists(rawArtists, opts.artists, opts.minArtistPosts);

  if (characters.length < opts.characters) {
    console.warn(`  ! Only found ${characters.length} characters (requested ${opts.characters})`);
  }
  if (artists.length < opts.artists) {
    console.warn(`  ! Only found ${artists.length} artists (requested ${opts.artists})`);
  }

  const charHeaders = ['character', 'copyright', 'trigger', 'core_tags', 'count', 'url'];
  const artistHeaders = ['artist', 'trigger', 'count', 'url'];

  writeCsv(path.join(dataDir, 'characters.csv'), charHeaders, characters);
  writeCsv(path.join(dataDir, 'artists.csv'), artistHeaders, artists);
  const metaPath = writeCatalogMeta(characters, artists, opts);

  console.log('\nCatalog written:');
  console.log(`  ${path.join(dataDir, 'characters.csv')} (${characters.length.toLocaleString()} rows)`);
  console.log(`  ${path.join(dataDir, 'artists.csv')} (${artists.length.toLocaleString()} rows)`);
  console.log(`  ${metaPath}`);

  console.log('\nTop series:');
  for (const [series, count] of summarizeCopyrights(characters)) {
    console.log(`  ${series}: ${count}`);
  }

  console.log('\nTop artists:');
  for (const row of artists.slice(0, 10)) {
    console.log(`  ${row.artist} (${row.count?.toLocaleString() ?? 0})`);
  }

  console.log('\nNext:');
  console.log('  npm run build:animadex');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

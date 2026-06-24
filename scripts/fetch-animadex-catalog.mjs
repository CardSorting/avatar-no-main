#!/usr/bin/env node
/**
 * Expand AnimaDex catalog by fetching popular characters and artists from Danbooru.
 * Merges with existing CSVs and AnimaDex samples.
 *
 * Env:
 *   ANIMADEX_CHAR_LIMIT   — max characters to fetch (default 80)
 *   ANIMADEX_ARTIST_LIMIT — max artists to fetch (default 40)
 *   ANIMADEX_MIN_POSTS    — minimum post_count (default 500 chars, 25 artists)
 *   ANIMADEX_SAMPLES_DIR  — path to AnimaDex samples (default ../AnimaDex-main/samples)
 *
 * For large catalogs (1000+), prefer the HuggingFace bulk importer:
 *   npm run import:animadex-bulk -- --characters 5000 --artists 5000
 *
 * Usage:
 *   node scripts/fetch-animadex-catalog.mjs
 *   node scripts/fetch-animadex-catalog.mjs --characters 120 --artists 60
 */

import fs from 'node:fs';
import path from 'node:path';
import {
  dataDir,
  defaultSamplesDir,
  displayTrigger,
  danbooruUrl,
  ensureAnimadexDirs,
  loadArtists,
  loadCharacters,
  pickCoreTags,
  seedFromSamples,
  writeCsv,
} from './animadex-catalog-lib.mjs';

const DANBOORU = 'https://danbooru.donmai.us';
const USER_AGENT = 'avatar-animadex-fetch/1';

function parseArgs(argv) {
  const opts = {
    characters: Number(process.env.ANIMADEX_CHAR_LIMIT) || 80,
    artists: Number(process.env.ANIMADEX_ARTIST_LIMIT) || 40,
    minCharPosts: Number(process.env.ANIMADEX_MIN_CHAR_POSTS) || 500,
    minArtistPosts: Number(process.env.ANIMADEX_MIN_ARTIST_POSTS) || 25,
    delayMs: Number(process.env.ANIMADEX_FETCH_DELAY_MS) || 350,
    samplesDir: process.env.ANIMADEX_SAMPLES_DIR || defaultSamplesDir,
    skipMetadata: false,
  };

  for (let i = 2; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--characters') opts.characters = Number(argv[++i]);
    else if (arg === '--artists') opts.artists = Number(argv[++i]);
    else if (arg === '--min-posts') {
      opts.minCharPosts = Number(argv[++i]);
      opts.minArtistPosts = Number(argv[++i]);
    } else if (arg === '--delay') opts.delayMs = Number(argv[++i]);
    else if (arg === '--samples-dir') opts.samplesDir = argv[++i];
    else if (arg === '--skip-metadata') opts.skipMetadata = true;
    else if (arg === '--help') {
      console.log(`Usage: node scripts/fetch-animadex-catalog.mjs [options]

Options:
  --characters N       Target character count (default 80)
  --artists N          Target artist count (default 40)
  --min-posts C A      Min post_count for characters and artists
  --delay MS           Delay between metadata requests (default 350)
  --samples-dir PATH   AnimaDex samples directory
  --skip-metadata      Only fetch tag lists, skip related-tag enrichment
`);
      process.exit(0);
    }
  }
  return opts;
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function danbooruGet(endpoint, params = {}) {
  const url = new URL(`${DANBOORU}/${endpoint}`);
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, String(value));
  }
  const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT } });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Danbooru ${res.status} ${endpoint}: ${body.slice(0, 200)}`);
  }
  return res.json();
}

async function fetchTagPage(category, page, limit = 100) {
  return danbooruGet('tags.json', {
    'search[category]': category,
    'search[order]': 'count',
    limit,
    page,
    only: 'name,post_count',
  });
}

async function fetchAllTags(category, targetCount, minPosts) {
  const tags = [];
  let page = 1;
  while (tags.length < targetCount) {
    const batch = await fetchTagPage(category, page);
    if (!Array.isArray(batch) || batch.length === 0) break;
    for (const tag of batch) {
      if ((tag.post_count ?? 0) < minPosts) continue;
      tags.push(tag);
      if (tags.length >= targetCount) break;
    }
    if (batch.length < 100) break;
    page += 1;
    await sleep(200);
  }
  return tags.slice(0, targetCount);
}

async function fetchCharacterMetadata(name, delayMs) {
  const [copyrightRes, generalRes] = await Promise.all([
    danbooruGet('related_tag.json', { query: name, category: 'copyright', limit: 5 }),
    danbooruGet('related_tag.json', { query: name, category: 'general', limit: 40 }),
  ]);

  const copyright =
    copyrightRes?.related_tags?.[0]?.tag?.name ??
    copyrightRes?.wiki_page_tags?.find((t) => t.category === 3)?.name ??
    'original';

  const coreTags = pickCoreTags(generalRes?.related_tags ?? []);
  await sleep(delayMs);
  return { copyright, core_tags: coreTags };
}

function mergeCharacters(existing, incoming) {
  const map = new Map(existing.map((r) => [r.character, r]));
  for (const row of incoming) {
    const prev = map.get(row.character);
    if (!prev || (row.count ?? 0) >= (prev.count ?? 0)) {
      map.set(row.character, { ...prev, ...row });
    }
  }
  return [...map.values()].sort((a, b) => (b.count || 0) - (a.count || 0));
}

function mergeArtists(existing, incoming) {
  const map = new Map(existing.map((r) => [r.artist, r]));
  for (const row of incoming) {
    const prev = map.get(row.artist);
    if (!prev || (row.count ?? 0) >= (prev.count ?? 0)) {
      map.set(row.artist, { ...prev, ...row });
    }
  }
  return [...map.values()].sort((a, b) => (b.count || 0) - (a.count || 0));
}

async function main() {
  const opts = parseArgs(process.argv);
  ensureAnimadexDirs();

  if (!fs.existsSync(path.join(dataDir, 'characters.csv'))) {
    seedFromSamples(opts.samplesDir);
  }

  const existingChars = loadCharacters();
  const existingArtists = loadArtists();

  console.log(`Fetching up to ${opts.characters} characters and ${opts.artists} artists from Danbooru...`);
  console.log(`Existing catalog: ${existingChars.length} characters, ${existingArtists.length} artists`);

  const [charTags, artistTags] = await Promise.all([
    fetchAllTags(4, opts.characters, opts.minCharPosts),
    fetchAllTags(1, opts.artists, opts.minArtistPosts),
  ]);

  console.log(`Tag index: ${charTags.length} characters, ${artistTags.length} artists`);

  const fetchedCharacters = [];
  for (let i = 0; i < charTags.length; i += 1) {
    const tag = charTags[i];
    const base = {
      character: tag.name,
      copyright: 'original',
      trigger: displayTrigger(tag.name, 'original'),
      core_tags: '',
      count: tag.post_count ?? 0,
      url: danbooruUrl(tag.name),
    };

    if (!opts.skipMetadata) {
      process.stdout.write(`\r  character metadata ${i + 1}/${charTags.length}: ${tag.name}          `);
      try {
        const meta = await fetchCharacterMetadata(tag.name, opts.delayMs);
        base.copyright = meta.copyright;
        base.trigger = displayTrigger(tag.name, meta.copyright);
        base.core_tags = meta.core_tags;
      } catch (err) {
        console.warn(`\n  ! metadata failed for ${tag.name}: ${err.message}`);
      }
    }
    fetchedCharacters.push(base);
  }
  if (!opts.skipMetadata) process.stdout.write('\n');

  const fetchedArtists = artistTags.map((tag) => ({
    artist: tag.name,
    trigger: tag.name.replace(/_/g, ' '),
    count: tag.post_count ?? 0,
    url: danbooruUrl(tag.name),
  }));

  const mergedCharacters = mergeCharacters(existingChars, fetchedCharacters).slice(0, opts.characters);
  const mergedArtists = mergeArtists(existingArtists, fetchedArtists).slice(0, opts.artists);

  const charHeaders = ['character', 'copyright', 'trigger', 'core_tags', 'count', 'url'];
  const artistHeaders = ['artist', 'trigger', 'count', 'url'];

  writeCsv(path.join(dataDir, 'characters.csv'), charHeaders, mergedCharacters);
  writeCsv(path.join(dataDir, 'artists.csv'), artistHeaders, mergedArtists);

  console.log('\nCatalog written:');
  console.log(`  ${path.join(dataDir, 'characters.csv')} (${mergedCharacters.length} rows)`);
  console.log(`  ${path.join(dataDir, 'artists.csv')} (${mergedArtists.length} rows)`);

  const copyrights = new Map();
  for (const row of mergedCharacters) {
    copyrights.set(row.copyright, (copyrights.get(row.copyright) ?? 0) + 1);
  }
  const topSeries = [...copyrights.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);
  console.log('\nTop series in catalog:');
  for (const [series, count] of topSeries) {
    console.log(`  ${series}: ${count}`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

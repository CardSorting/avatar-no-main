import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {
  GACHA_MEDIA_DIR,
  GACHA_PLACEHOLDERS_DIR,
  GENERATION_BASE_PATH,
  GENERATION_TEASE_URL,
  isFlatMediaPortrait,
  isPathContainedIn,
} from "./paths";

export { GENERATION_BASE_PATH, GENERATION_TEASE_URL };

const MYSTERY_PLACEHOLDER_COUNT = 10;

let mysteryMd5Cache: Set<string> | null = null;
let duplicateMd5Cache: Set<string> | null = null;
let generationBaseDataUrlCache: string | null | undefined;

function fileMd5(filePath: string): string {
  const data = fs.readFileSync(filePath);
  return crypto.createHash("md5").update(data).digest("hex");
}

function mysteryTemplateMd5s(): Set<string> {
  if (mysteryMd5Cache) return mysteryMd5Cache;

  const hashes = new Set<string>();
  for (let index = 1; index <= MYSTERY_PLACEHOLDER_COUNT; index += 1) {
    const file = path.join(GACHA_PLACEHOLDERS_DIR, `mystery-${String(index).padStart(2, "0")}.png`);
    if (fs.existsSync(file)) hashes.add(fileMd5(file));
  }

  const cipherPortrait = path.join(GACHA_MEDIA_DIR, "cipher_nine.png");
  if (fs.existsSync(cipherPortrait)) hashes.add(fileMd5(cipherPortrait));

  mysteryMd5Cache = hashes;
  return hashes;
}

/**
 * Bulk-copy detection (apply-mystery-placeholders.mjs). Only flat media-root
 * PNGs participate — nested subpaths cannot pollute duplicate collision sets.
 */
function duplicatePortraitMd5s(): Set<string> {
  if (duplicateMd5Cache) return duplicateMd5Cache;

  const counts = new Map<string, number>();
  try {
    for (const entry of fs.readdirSync(GACHA_MEDIA_DIR)) {
      if (!entry.endsWith(".png")) continue;
      const target = path.join(GACHA_MEDIA_DIR, entry);
      if (!isFlatMediaPortrait(target)) continue;
      const md5 = fileMd5(target);
      counts.set(md5, (counts.get(md5) ?? 0) + 1);
    }
  } catch {
    duplicateMd5Cache = new Set();
    return duplicateMd5Cache;
  }

  const duplicates = new Set<string>();
  for (const [md5, count] of counts) {
    if (count >= 2) duplicates.add(md5);
  }

  duplicateMd5Cache = duplicates;
  return duplicates;
}

function portraitMd5(imagePath: string): string | null {
  if (!isPathContainedIn(GACHA_MEDIA_DIR, imagePath)) return null;
  try {
    if (!fs.existsSync(imagePath)) return null;
    return fileMd5(imagePath);
  } catch {
    return null;
  }
}

/** True when the portrait is a catalog mystery silhouette (large ?), not custom art. */
export function isMysteryPlaceholderPortrait(imagePath: string): boolean {
  if (!isPathContainedIn(GACHA_MEDIA_DIR, imagePath)) return false;

  const md5 = portraitMd5(imagePath);
  if (!md5) return false;
  if (mysteryTemplateMd5s().has(md5)) return true;

  // Duplicate-hash mystery only applies to flat media-root portraits (bulk copies).
  if (!isFlatMediaPortrait(imagePath)) return false;
  return duplicatePortraitMd5s().has(md5);
}

function readDataUrl(filePath: string): string | null {
  if (!isPathContainedIn(GACHA_MEDIA_DIR, filePath)) return null;
  try {
    if (!fs.existsSync(filePath)) return null;
    const bytes = fs.readFileSync(filePath);
    const mime = path.extname(filePath).toLowerCase() === ".webp" ? "image/webp" : "image/png";
    return `data:${mime};base64,${bytes.toString("base64")}`;
  } catch {
    return null;
  }
}

/** Shared gacha art for catalog/reveal UI (never used as a generation reference). */
export function generationBaseDataUrl(): string | null {
  if (generationBaseDataUrlCache !== undefined) return generationBaseDataUrlCache;
  generationBaseDataUrlCache = readDataUrl(GENERATION_BASE_PATH);
  return generationBaseDataUrlCache;
}

/**
 * Reference image for OpenRouter img2img. Mystery catalog portraits return null so
 * generation is pure text-to-image from the recipe prompt — no placeholder art.
 */
export function resolveGenerationReferenceImage(imagePath: string): string | null {
  if (isMysteryPlaceholderPortrait(imagePath)) return null;
  if (path.resolve(imagePath) === path.resolve(GENERATION_BASE_PATH)) return null;
  return readDataUrl(imagePath);
}

/** Pack reveal / activity tease URL — use catalog.publicPortraitUrl() for CharacterMeta. */

export function generationBasePath(): string {
  return GENERATION_BASE_PATH;
}

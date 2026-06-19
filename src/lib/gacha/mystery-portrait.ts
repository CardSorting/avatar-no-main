import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const MEDIA_DIR = path.join(process.cwd(), "collection/gacha/media");
const PLACEHOLDER_DIR = path.join(MEDIA_DIR, "placeholders");
const GENERATION_BASE_PATH = path.join(PLACEHOLDER_DIR, "generation-base.png");
const MYSTERY_PLACEHOLDER_COUNT = 10;

/** Public URL for the neutral img2img / pack-tease silhouette (no "?"). */
export const GENERATION_TEASE_URL = "/gacha/assets/generation-tease";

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
    const file = path.join(PLACEHOLDER_DIR, `mystery-${String(index).padStart(2, "0")}.png`);
    if (fs.existsSync(file)) hashes.add(fileMd5(file));
  }

  const cipherPortrait = path.join(MEDIA_DIR, "cipher_nine.png");
  if (fs.existsSync(cipherPortrait)) hashes.add(fileMd5(cipherPortrait));

  mysteryMd5Cache = hashes;
  return hashes;
}

/** Matches apply-mystery-placeholders.mjs bulk-copy detection. */
function duplicatePortraitMd5s(): Set<string> {
  if (duplicateMd5Cache) return duplicateMd5Cache;

  const counts = new Map<string, number>();
  try {
    for (const entry of fs.readdirSync(MEDIA_DIR)) {
      if (!entry.endsWith(".png")) continue;
      const target = path.join(MEDIA_DIR, entry);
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
  try {
    if (!fs.existsSync(imagePath)) return null;
    return fileMd5(imagePath);
  } catch {
    return null;
  }
}

/** True when the portrait is a catalog mystery silhouette (large ?), not custom art. */
export function isMysteryPlaceholderPortrait(imagePath: string): boolean {
  const md5 = portraitMd5(imagePath);
  if (!md5) return false;
  return mysteryTemplateMd5s().has(md5) || duplicatePortraitMd5s().has(md5);
}

function readDataUrl(filePath: string): string | null {
  try {
    if (!fs.existsSync(filePath)) return null;
    const bytes = fs.readFileSync(filePath);
    return `data:image/png;base64,${bytes.toString("base64")}`;
  } catch {
    return null;
  }
}

/** Neutral bust silhouette for img2img when the catalog portrait is a mystery placeholder. */
export function generationBaseDataUrl(): string | null {
  if (generationBaseDataUrlCache !== undefined) return generationBaseDataUrlCache;
  generationBaseDataUrlCache = readDataUrl(GENERATION_BASE_PATH);
  return generationBaseDataUrlCache;
}

/**
 * Reference image bytes for OpenRouter. Custom portraits pass through; mystery
 * placeholders use the neutral generation base (no "?") instead of the tease art.
 */
export function resolveGenerationReferenceImage(imagePath: string): string | null {
  if (isMysteryPlaceholderPortrait(imagePath)) {
    return generationBaseDataUrl();
  }
  return readDataUrl(imagePath);
}

/** Pack reveal / activity tease URL — never the "?" mystery portrait. */
export function teasePortraitUrl(imagePath: string): string | null {
  if (isMysteryPlaceholderPortrait(imagePath)) return GENERATION_TEASE_URL;
  return null;
}

export function generationBasePath(): string {
  return GENERATION_BASE_PATH;
}

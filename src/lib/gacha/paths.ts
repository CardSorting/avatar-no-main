import path from "node:path";
import { GACHA_DIR } from "../config";

/** Canonical gacha media root — all portrait PNGs live here or in approved subdirs. */
export const GACHA_MEDIA_DIR = path.join(GACHA_DIR, "media");

/** Mystery silhouette templates (never sent to generation providers). */
export const GACHA_PLACEHOLDERS_DIR = path.join(GACHA_MEDIA_DIR, "placeholders");

/** Shared user-facing art for collections that do not have a revealed card yet. */
export const GENERATION_BASE_FILENAME = "default-gacha-collection.webp";
export const GENERATION_BASE_PATH = path.join(GACHA_PLACEHOLDERS_DIR, GENERATION_BASE_FILENAME);

/** Pack-reveal tease route — UI only, never an OpenRouter reference. */
export const GENERATION_TEASE_URL = "/gacha/assets/generation-tease";

const PORTRAIT_URL_PREFIX = "/gacha/characters";
const CHARACTER_ID_RE = /^[a-z0-9][a-z0-9_-]*$/i;

/** True when `candidate` resolves inside `root` (blocks `..` traversal). */
export function isPathContainedIn(root: string, candidate: string): boolean {
  const rootResolved = path.resolve(root);
  const candidateResolved = path.resolve(candidate);
  if (candidateResolved === rootResolved) return true;
  return candidateResolved.startsWith(rootResolved + path.sep);
}

/**
 * Resolves segments under `root` or returns null when the result escapes the root.
 */
export function resolveContainedPath(root: string, ...segments: string[]): string | null {
  if (segments.some((s) => !s || s.includes("\0"))) return null;
  const resolved = path.resolve(root, ...segments);
  return isPathContainedIn(root, resolved) ? resolved : null;
}

/**
 * Resolves a manifest-relative image path and confines it to {@link GACHA_MEDIA_DIR}.
 */
export function resolveManifestImagePath(manifestDir: string, imageRel: string): string | null {
  if (!imageRel || imageRel.includes("\0")) return null;
  const resolved = path.resolve(manifestDir, imageRel);
  return isPathContainedIn(GACHA_MEDIA_DIR, resolved) ? resolved : null;
}

/** Flat media-root portrait path for a catalog character id (no traversal). */
export function flatPortraitPath(characterId: string): string | null {
  if (!CHARACTER_ID_RE.test(characterId)) return null;
  return resolveContainedPath(GACHA_MEDIA_DIR, `${characterId}.png`);
}

/** Public portrait URL — never exposes filesystem subpaths. */
export function characterPortraitUrl(characterId: string): string | null {
  if (!CHARACTER_ID_RE.test(characterId)) return null;
  return `${PORTRAIT_URL_PREFIX}/${encodeURIComponent(characterId)}/portrait`;
}

/** True when the portrait file sits directly under media root (not a nested subpath). */
export function isFlatMediaPortrait(imagePath: string): boolean {
  const resolved = path.resolve(imagePath);
  return path.dirname(resolved) === path.resolve(GACHA_MEDIA_DIR);
}

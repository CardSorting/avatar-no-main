import fs from "node:fs";
import path from "node:path";
import { GACHA_DIR, DEFAULT_MODEL } from "../config";
import { loadBlueprint, categoryBlueprint } from "./blueprint";
import { isMysteryPlaceholderPortrait } from "./mystery-portrait";
import {
  characterPortraitUrl,
  GENERATION_TEASE_URL,
  isPathContainedIn,
  resolveContainedPath,
  resolveManifestImagePath,
  GACHA_MEDIA_DIR,
} from "./paths";
import type {
  BoosterCase,
  CatalogIndex,
  CategoryMeta,
  CharacterMeta,
  Variation,
} from "../types";

/**
 * Loads the gacha index and discovers character manifests from
 * priv/gacha/characters/(category)/(id).json via priv/gacha/character-index.json.
 *
 * Port of legacy Elixir gacha/catalog.ex. Each base character
 * ships as a sealed booster case (default 6 boxes x 36 packs x 10 cards =
 * 2,160 pulls); variations are print runs inside that case.
 */

const STANDARD_CASE: BoosterCase = buildCase(6, 36, 10);

function buildCase(boxesPerCase: number, packsPerBox: number, cardsPerPack: number): BoosterCase {
  const totalPacks = boxesPerCase * packsPerBox;
  return {
    boxesPerCase,
    packsPerBox,
    cardsPerPack,
    totalPacks,
    totalCards: totalPacks * cardsPerPack,
  };
}

// ---- Index cache keyed on the mtime of the two source files (Catalog cache) ----
let indexCache: { mtime: number; index: CatalogIndex } | null = null;

function catalogMtime(): number {
  let max = 0;
  for (const name of ["index.json", "character-index.json"]) {
    const p = path.join(GACHA_DIR, name);
    try {
      const stat = fs.statSync(p);
      max = Math.max(max, stat.mtimeMs);
    } catch {
      /* ignore */
    }
  }
  return max;
}

/** Template key for a character + variation print run (Catalog.template_id/2). */
export function templateId(characterId: string, variationId: string): string {
  return `${characterId}::${variationId}`;
}

/** Splits a template id back into [characterId, variationId]. */
export function parseTemplateId(id: string): [string, string] | null {
  const idx = id.indexOf("::");
  if (idx === -1) return null;
  return [id.slice(0, idx), id.slice(idx + 2)];
}

/** Default even-split copies per variation (BoosterCase.default_copies_per_variation/2). */
export function defaultCopiesPerVariation(variationCount: number, c: BoosterCase): number {
  if (variationCount <= 0) return 0;
  return Math.max(Math.floor(c.totalCards / variationCount), 1);
}

/**
 * Build the variation list for a collection character from its category
 * blueprint (Catalog.build_category_variation_stubs/3 + personalize).
 */
function categoryVariations(
  blueprintId: string,
  categoryId: string,
  characterName: string,
): Variation[] {
  const blueprint = loadBlueprint(blueprintId);
  if (!blueprint) return [];
  const cat = categoryBlueprint(blueprint, categoryId);
  if (!cat) return [];

  return cat.slots.map((slot) => ({
    id: slot.id,
    name: variationName(characterName, slot.id),
    recipe: {
      gachaTier: slot.gachaTier,
      variantKind: slot.variantKind,
      collectionTier: slot.collectionTier,
      printRun: { copiesPerCase: slot.copiesPerCase },
    },
    copiesPerCase: Math.max(slot.copiesPerCase, 1),
  }));
}

/** Human-facing variation name (Catalog.variation_name/2 — title-cases the slot id). */
function variationName(_characterName: string, slotId: string): string {
  return slotId
    .split("_")
    .map((w) => (w.length ? w[0].toUpperCase() + w.slice(1) : w))
    .join(" ");
}

function loadIndexUncached(): CatalogIndex {
  const indexPath = path.join(GACHA_DIR, "index.json");
  const indexJson = JSON.parse(fs.readFileSync(indexPath, "utf8")) as Record<string, unknown>;

  const model = (indexJson.model as string) ?? DEFAULT_MODEL;

  const bc = (indexJson.boosterCase ?? {}) as Record<string, number>;
  const boosterCase = bc.boxesPerCase
    ? buildCase(bc.boxesPerCase, bc.packsPerBox, bc.cardsPerPack)
    : STANDARD_CASE;

  const categories: CategoryMeta[] = ((indexJson.categories as unknown[]) ?? []).map(
    (raw) => {
      const c = raw as Record<string, unknown>;
      return {
        id: String(c.id),
        name: String(c.name),
        description: c.description as string | undefined,
        collection: c.collection === true,
      };
    },
  );

  // Default (legacy) variations from index.json "variations"/"recipes".
  const variationDefaults: Variation[] = normalizeVariations(
    (indexJson.variations ?? indexJson.recipes ?? []) as unknown[],
    boosterCase,
  );

  const characters = discoverCharacters(variationDefaults, boosterCase);

  return { model, categories, variationDefaults, boosterCase, characters };
}

function normalizeVariations(raw: unknown[], c: BoosterCase): Variation[] {
  if (!Array.isArray(raw) || raw.length === 0) return [];
  const count = raw.length;
  return raw.map((entry) => {
    const v = entry as Record<string, unknown>;
    const recipe = (v.recipe ?? {}) as Record<string, unknown>;
    const id = String(v.id);
    return {
      id,
      name: String(v.name ?? id),
      recipe,
      copiesPerCase: defaultCopiesPerVariation(count, c),
    };
  });
}

/** Discovers characters from character-index.json (Catalog.discover_from_character_index/3). */
function discoverCharacters(
  indexVariations: Variation[],
  defaultCase: BoosterCase,
): CharacterMeta[] {
  const charIndexPath = path.join(GACHA_DIR, "character-index.json");
  const body = JSON.parse(fs.readFileSync(charIndexPath, "utf8")) as {
    characters?: Array<Record<string, unknown>>;
  };
  const entries = body.characters ?? [];

  const out: CharacterMeta[] = [];
  for (const entry of entries) {
    const id = entry.id as string;
    const name = entry.name as string;
    const category = entry.category as string;
    const image = entry.image as string;
    const manifestRel = entry.manifestPath as string;
    if (!id || !name || !category || !image || !manifestRel) continue;

    const manifestPath = resolveContainedPath(GACHA_DIR, manifestRel);
    if (!manifestPath) continue;
    const manifestDir = path.dirname(manifestPath);
    const imagePath = resolveManifestImagePath(manifestDir, image);
    if (!imagePath) continue;

    let variations: Variation[];
    if (entry.collection === true && typeof entry.variationBlueprint === "string") {
      variations = categoryVariations(entry.variationBlueprint as string, category, name);
    } else {
      variations = indexVariations;
    }

    out.push({
      id: id.trim(),
      name: name.trim(),
      category: category.trim(),
      manifestPath,
      imagePath,
      variations,
    });
  }
  // Catalog sorts roster by id elsewhere; keep index order here.
  return out;
}

/** Loads index metadata + all character manifests (Catalog.load_index/0, cached). */
export function loadIndex(): CatalogIndex {
  const mtime = catalogMtime();
  if (indexCache && indexCache.mtime === mtime) return indexCache.index;
  const index = loadIndexUncached();
  indexCache = { mtime, index };
  return index;
}

/** Finds a character by id. */
export function findCharacter(characterId: string): CharacterMeta | undefined {
  return loadIndex().characters.find((c) => c.id === characterId);
}

/** Public portrait URL for UI surfaces (tease silhouette for mystery collections). */
export function publicPortraitUrl(meta: CharacterMeta): string | null {
  if (!portraitAvailable(meta)) return null;
  if (isMysteryPlaceholderPortrait(meta.imagePath)) return GENERATION_TEASE_URL;
  return characterPortraitUrl(meta.id);
}

/** Public URL for a character portrait when the reference image exists. */
export function portraitUrl(meta: CharacterMeta): string | null {
  return publicPortraitUrl(meta);
}

/** Tease image during pack reveal — neutral silhouette for mystery collections. */
export function teasePortraitUrl(meta: CharacterMeta): string | null {
  return publicPortraitUrl(meta);
}

export { GENERATION_TEASE_URL, isMysteryPlaceholderPortrait };

export function portraitAvailable(meta: { imagePath: string }): boolean {
  try {
    return fs.existsSync(meta.imagePath);
  } catch {
    return false;
  }
}

/** Absolute filesystem path for a character portrait, if present and contained in media root. */
export function portraitPath(characterId: string): string | null {
  const meta = findCharacter(characterId);
  if (!meta) return null;
  if (!portraitAvailable(meta)) return null;
  if (!isPathContainedIn(GACHA_MEDIA_DIR, meta.imagePath)) return null;
  return meta.imagePath;
}

export { STANDARD_CASE };

import fs from "node:fs";
import path from "node:path";
import { GACHA_DIR } from "../config";
import type { Blueprint, BlueprintSlot, CategoryBlueprint } from "../types";

/**
 * Loads shared variation blueprints for collection characters.
 * Port of backend/lib/avatar_backend/gacha/blueprint.ex.
 *
 * Blueprints describe layered accent slots and print-run metadata so stock
 * seeding and catalog discovery avoid per-character variation sidecars.
 */

const cache = new Map<string, Blueprint>();

function normalizeSlots(slots: unknown): BlueprintSlot[] {
  if (!Array.isArray(slots)) return [];
  return slots.map((slot: Record<string, unknown>) => ({
    id: String(slot.id ?? ""),
    gachaTier: String(slot.gachaTier ?? slot.gacha_tier ?? "r"),
    variantKind: (slot.variantKind ?? slot.variant_kind) as string | undefined,
    collectionTier: (slot.collectionTier ?? slot.collection_tier) as number | undefined,
    copiesPerCase: Number(slot.copiesPerCase ?? slot.copies_per_case ?? 1),
  }));
}

function normalizeCategories(categories: unknown): Record<string, CategoryBlueprint> {
  if (typeof categories !== "object" || categories === null) return {};
  const out: Record<string, CategoryBlueprint> = {};
  for (const [id, cat] of Object.entries(categories as Record<string, Record<string, unknown>>)) {
    out[id] = {
      spotlight: cat.spotlight as string | undefined,
      slots: normalizeSlots(cat.slots),
    };
  }
  return out;
}

/** Loads a blueprint JSON file from priv/gacha/blueprints (memoized). */
export function loadBlueprint(blueprintId: string): Blueprint | null {
  const cached = cache.get(blueprintId);
  if (cached) return cached;

  const file = path.join(GACHA_DIR, "blueprints", `${blueprintId}.json`);
  if (!fs.existsSync(file)) return null;

  const json = JSON.parse(fs.readFileSync(file, "utf8")) as Record<string, unknown>;
  const legacySlots = normalizeSlots(json.slots ?? []);

  const blueprint: Blueprint = {
    id: String(json.id ?? blueprintId),
    caseTotal: Number(json.caseTotal ?? json.case_total ?? 2160),
    expectedVariationsPerCharacter: Number(
      json.expectedVariationsPerCharacter ??
        json.expected_variations_per_character ??
        legacySlots.length,
    ),
    categories: normalizeCategories(json.categories ?? {}),
    slots: legacySlots,
  };

  cache.set(blueprintId, blueprint);
  return blueprint;
}

/** Returns category-specific blueprint slots (Blueprint.category_blueprint/2). */
export function categoryBlueprint(
  blueprint: Blueprint,
  categoryId: string,
): CategoryBlueprint | null {
  const cat = blueprint.categories[categoryId];
  if (cat) return cat;
  if (blueprint.slots.length > 0) return { slots: blueprint.slots };
  return null;
}

/** Slot copy counts keyed by variation id (Blueprint.slot_copies/2). */
export function slotCopies(blueprint: Blueprint, categoryId: string): Record<string, number> {
  const cat = categoryBlueprint(blueprint, categoryId);
  if (!cat) return {};
  const out: Record<string, number> = {};
  for (const slot of cat.slots) out[slot.id] = slot.copiesPerCase;
  return out;
}

/** Total sealed-case capacity for one character (Blueprint.character_capacity/2). */
export function characterCapacity(blueprint: Blueprint, categoryId: string): number {
  const cat = categoryBlueprint(blueprint, categoryId);
  if (!cat) return 0;
  return cat.slots.reduce((acc, slot) => acc + slot.copiesPerCase, 0);
}

import { loadIndex } from "./catalog";
import { availableSlots } from "./stock";
import type { CatalogIndex, RarityTier, RateTable, Variation } from "../types";

/**
 * Weighted gacha pool selection.
 * Port of backend/lib/avatar_backend/gacha/pool.ex (core rate-table + weighted
 * pick). The full Elixir version layers per-user pity/spark/sr-floor/novelty
 * boosts via Registry; those personalization multipliers are TODO stubs here
 * (see welfare.ts) and currently resolve to 1.0, matching an anonymous pull.
 */

const DEFAULT_TIER_WEIGHTS: Record<RarityTier, number> = {
  ur: 100,
  ssr: 400,
  sr: 1500,
  r: 8000,
};

const FEATURED_VARIATIONS = new Set(["archetype", "ascended", "mythic"]);

export function tierWeights(): Record<RarityTier, number> {
  return DEFAULT_TIER_WEIGHTS;
}

function tierRank(tier: string): number {
  return tier === "ur" ? 0 : tier === "ssr" ? 1 : tier === "sr" ? 2 : 3;
}

/** Normalized percentage rates for UI disclosure (Pool.rate_table/0). */
export function rateTable(): RateTable {
  const weights = tierWeights();
  const total = Object.values(weights).reduce((a, b) => a + b, 0);
  const round2 = (n: number) => Math.round(n * 100) / 100;

  const parts = (Object.entries(weights) as Array<[RarityTier, number]>)
    .sort((a, b) => tierRank(a[0]) - tierRank(b[0]))
    .map(([tier, w]) => `${tier.toUpperCase()} ${Math.round((w / total) * 1000) / 10}%`);

  return {
    ur: round2((weights.ur / total) * 100),
    ssr: round2((weights.ssr / total) * 100),
    sr: round2((weights.sr / total) * 100),
    r: round2((weights.r / total) * 100),
    label: parts.join(" \u00b7 "),
  };
}

export function variationTier(variation: Variation): RarityTier {
  const recipe = variation.recipe ?? {};
  const tier = (recipe.gachaTier ?? (recipe as Record<string, unknown>).rarityTier) as
    | string
    | undefined;
  const t = typeof tier === "string" ? tier.toLowerCase() : "r";
  return (["ur", "ssr", "sr", "r"].includes(t) ? t : "r") as RarityTier;
}

interface PoolEntry {
  characterId: string;
  variation: Variation;
  tier: RarityTier;
  category: string;
  weight: number;
}

/** Builds weighted slot entries (Pool.build_entries/6 — anonymous, no pity). */
function buildEntries(
  index: CatalogIndex,
  slots: Array<[string, string]>,
  featuredCategory: string | null,
  spotlightCharacterId: string | null,
): PoolEntry[] {
  const charIndex = new Map(index.characters.map((c) => [c.id, c]));
  const entries: PoolEntry[] = [];

  for (const [characterId, variationId] of slots) {
    const character = charIndex.get(characterId);
    if (!character) continue;
    const variation = character.variations.find((v) => v.id === variationId);
    if (!variation) continue;

    const tier = variationTier(variation);
    const base = tierWeights()[tier] ?? tierWeights().r;
    const featuredBoost = featuredRateBoost(variation, character.category, featuredCategory);
    const spotlightBoost =
      spotlightCharacterId && characterId === spotlightCharacterId ? 1.75 : 1.0;
    const weight = Math.max(Math.trunc(base * featuredBoost * spotlightBoost), 1);

    entries.push({ characterId, variation, tier, category: character.category, weight });
  }
  return entries.filter((e) => e.weight > 0);
}

function featuredRateBoost(
  variation: Variation,
  category: string,
  featuredCategory: string | null,
): number {
  if (!featuredCategory) return 1.0;
  const onBanner = category === featuredCategory;
  if (!onBanner) return 1.0;
  const kind = (variation.recipe?.variantKind as string | undefined) ?? "";
  const signature = FEATURED_VARIATIONS.has(variation.id);
  const rateUp = 2.0;
  if (variation.id === "mythic") return rateUp * 1.5;
  if (signature) return rateUp;
  if (kind === "spotlight") return rateUp * 1.35;
  if (kind === "category_accent") return rateUp * 1.2;
  if (kind === "category_r_accent") return rateUp * 1.1;
  if (kind === "sr_print" || kind === "r_print") return 1.05;
  return 1.1;
}

function weightedPick(entries: PoolEntry[]): PoolEntry | null {
  if (entries.length === 0) return null;
  const total = entries.reduce((a, e) => a + e.weight, 0);
  let roll = Math.floor(Math.random() * Math.max(total, 1)) + 1;
  for (const entry of entries) {
    if (roll <= entry.weight) return entry;
    roll -= entry.weight;
  }
  return entries[0];
}

/** Computes approximate tier percentages from current available stock. */
export function effectiveRates(
  featuredCategory: string | null = null,
  spotlightCharacterId: string | null = null,
): Record<string, number> {
  const index = loadIndex();
  const entries = buildEntries(index, availableSlots(), featuredCategory, spotlightCharacterId);
  const total = entries.reduce((a, e) => a + e.weight, 0);
  if (total === 0) return { slotCount: 0 };

  const byTier: Record<string, number> = {};
  for (const e of entries) byTier[e.tier] = (byTier[e.tier] ?? 0) + e.weight;
  const out: Record<string, number> = { slotCount: entries.length };
  for (const [tier, w] of Object.entries(byTier)) out[tier] = Math.round((w / total) * 10000) / 100;
  return out;
}

/**
 * Dry-run pick from current stock (Pool.pick/3, anonymous). Returns the chosen
 * character + variation without consuming stock.
 */
export function pick(
  featuredCategory: string | null = null,
  spotlightCharacterId: string | null = null,
): { characterId: string; variation: Variation; tier: RarityTier } | null {
  const index = loadIndex();
  const slots = availableSlots();
  if (slots.length === 0) return null;
  const entries = buildEntries(index, slots, featuredCategory, spotlightCharacterId);
  const entry = weightedPick(entries);
  if (!entry) return null;
  return { characterId: entry.characterId, variation: entry.variation, tier: entry.tier };
}

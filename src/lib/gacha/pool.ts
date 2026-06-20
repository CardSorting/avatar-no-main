import { loadIndex, templateId } from "./catalog";
import { availableSlots } from "./stock";
import { ownedTemplateIds, ownedCharacterIds } from "./registry";
import {
  getPity,
  forcedTier,
  pityWeightMultiplier,
  sparkGuaranteeActive,
  srFloorGuaranteeActive,
  type PityState,
} from "./welfare";
import type { CatalogIndex, RarityTier, RateTable, Variation } from "../types";

/**
 * Weighted gacha pool selection.
 * Port of legacy Elixir gacha/pool.ex — now including the per-user
 * welfare layer: soft/hard pity, SR drought relief, spark + SR-floor
 * guarantees, and the novelty / completion / duplicate / signature-chase /
 * ascension-chase / roster boosts that personalize odds when a uid is supplied.
 * Anonymous pulls (no uid) fall back to the base weighted table.
 */

const DEFAULT_TIER_WEIGHTS: Record<RarityTier, number> = {
  ur: 100,
  ssr: 400,
  sr: 1500,
  r: 8000,
};

const FEATURED_VARIATIONS = new Set(["archetype", "ascended", "mythic"]);

// Personalization multipliers (Pool.* @default Application env values).
const NOVELTY_BOOST = 1.2;
const COMPLETION_BOOST = 1.25;
const DUPLICATE_DAMPENING = 0.85;
const SIGNATURE_CHASE_BOOST = 1.4;
const ASCENSION_CHASE_BOOST = 1.25;
const ROSTER_BOOST = 1.15;
const SPOTLIGHT_RATE_UP = 1.75;
const SPOTLIGHT_PITY_ANCHOR_PERCENT = 50; // 0.5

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

interface PickContext {
  uid: string | null;
  pity: PityState;
  ownedTemplates: Set<string>;
  ownedCharacters: Set<string>;
  rosterMultiplier: number;
}

function buildContext(uid: string | null, index: CatalogIndex, featuredCategory: string | null): PickContext {
  const ownedTemplates = uid ? ownedTemplateIds(uid) : new Set<string>();
  const ownedCharacters = uid ? ownedCharacterIds(uid) : new Set<string>();
  const rosterMultiplier = categoryRosterMultiplier(uid, index, featuredCategory, ownedCharacters);
  return { uid, pity: getPity(uid), ownedTemplates, ownedCharacters, rosterMultiplier };
}

function categoryRosterMultiplier(
  uid: string | null,
  index: CatalogIndex,
  featuredCategory: string | null,
  ownedCharacters: Set<string>,
): number {
  if (!uid || !featuredCategory) return 1.0;
  const categoryCharacters = index.characters.filter((c) => c.category === featuredCategory).map((c) => c.id);
  if (categoryCharacters.length === 0) return 1.0;
  const ownsAny = categoryCharacters.some((id) => ownedCharacters.has(id));
  return ownsAny ? 1.0 : ROSTER_BOOST;
}

/** Builds weighted slot entries (Pool.build_entries/6). */
function buildEntries(
  index: CatalogIndex,
  slots: Array<[string, string]>,
  featuredCategory: string | null,
  spotlightCharacterId: string | null,
  ctx: PickContext,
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
    const spotlightBoost = spotlightCharacterId && characterId === spotlightCharacterId ? SPOTLIGHT_RATE_UP : 1.0;
    const masterworkBoost =
      variation.id === "mythic" && featuredCategory && character.category === featuredCategory ? 1.25 : 1.0;
    const pityMult = pityWeightMultiplier(ctx.pity, tier);
    const novelty = noveltyBoost(ctx, characterId, variation.id);
    const completion = completionBoost(ctx, characterId);
    const duplicate = duplicateDampening(ctx, tier, characterId, variation.id);
    const signatureChase = signatureChaseBoost(ctx, variation, characterId, spotlightCharacterId);
    const ascensionChase = ascensionChaseBoost(ctx, variation, characterId);

    const weight = Math.max(
      Math.trunc(
        base *
          featuredBoost *
          spotlightBoost *
          masterworkBoost *
          pityMult *
          novelty *
          completion *
          ctx.rosterMultiplier *
          duplicate *
          signatureChase *
          ascensionChase,
      ),
      1,
    );

    entries.push({ characterId, variation, tier, category: character.category, weight });
  }
  return entries.filter((e) => e.weight > 0);
}

function variantKind(variation: Variation): string {
  return ((variation.recipe?.variantKind as string | undefined) ?? "") as string;
}

function noveltyBoost(ctx: PickContext, characterId: string, variationId: string): number {
  if (!ctx.uid) return 1.0;
  return ctx.ownedTemplates.has(templateId(characterId, variationId)) ? 1.0 : NOVELTY_BOOST;
}

function completionBoost(ctx: PickContext, characterId: string): number {
  if (!ctx.uid) return 1.0;
  return ctx.ownedCharacters.has(characterId) ? 1.0 : COMPLETION_BOOST;
}

function duplicateDampening(ctx: PickContext, tier: string, characterId: string, variationId: string): number {
  if (!ctx.uid || tier !== "r") return 1.0;
  return ctx.ownedTemplates.has(templateId(characterId, variationId)) ? DUPLICATE_DAMPENING : 1.0;
}

function signatureChaseBoost(
  ctx: PickContext,
  variation: Variation,
  characterId: string,
  spotlightId: string | null,
): number {
  if (!ctx.uid || !spotlightId || characterId !== spotlightId) return 1.0;
  const archetypeTemplate = templateId(characterId, "archetype");
  const kind = variantKind(variation);
  if ((variation.id === "archetype" || kind === "spotlight") && !ctx.ownedTemplates.has(archetypeTemplate)) {
    return SIGNATURE_CHASE_BOOST;
  }
  return 1.0;
}

function ascensionChaseBoost(ctx: PickContext, variation: Variation, characterId: string): number {
  if (!ctx.uid || (variation.id !== "ascended" && variation.id !== "mythic")) return 1.0;
  const archetype = templateId(characterId, "archetype");
  const ascended = templateId(characterId, "ascended");
  if (ctx.ownedTemplates.has(archetype) && !ctx.ownedTemplates.has(ascended)) return ASCENSION_CHASE_BOOST;
  return 1.0;
}

function featuredRateBoost(
  variation: Variation,
  category: string,
  featuredCategory: string | null,
): number {
  if (!featuredCategory) return 1.0;
  const onBanner = category === featuredCategory;
  if (!onBanner) return 1.0;
  const kind = variantKind(variation);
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

// ---- guarantee-aware selection (Pool.select_entry/3) ----

function maybeSpotlightAnchor(entries: PoolEntry[], spotlightId: string | null): PoolEntry[] {
  if (!spotlightId) return entries;
  const spotlight = entries.filter((e) => e.characterId === spotlightId);
  if (spotlight.length > 0 && Math.floor(Math.random() * 100) + 1 <= SPOTLIGHT_PITY_ANCHOR_PERCENT) {
    return spotlight;
  }
  return entries;
}

function pickHighestTier(entries: PoolEntry[]): PoolEntry | null {
  return [...entries].sort((a, b) => tierRank(a.tier) - tierRank(b.tier))[0] ?? null;
}

function pickFromTier(entries: PoolEntry[], target: "ur" | "ssr", spotlightId: string | null): PoolEntry | null {
  if (target === "ur") {
    const pick = weightedPick(maybeSpotlightAnchor(entries.filter((e) => e.tier === "ur"), spotlightId));
    return pick ?? pickFromTier(entries, "ssr", spotlightId);
  }
  const pick = weightedPick(
    maybeSpotlightAnchor(entries.filter((e) => e.tier === "ur" || e.tier === "ssr"), spotlightId),
  );
  return pick ?? pickHighestTier(entries);
}

function pickSrPlus(entries: PoolEntry[], spotlightId: string | null): PoolEntry | null {
  return weightedPick(
    maybeSpotlightAnchor(
      entries.filter((e) => e.tier === "ur" || e.tier === "ssr" || e.tier === "sr"),
      spotlightId,
    ),
  );
}

function selectEntry(
  entries: PoolEntry[],
  ctx: PickContext,
  spotlightId: string | null,
): PoolEntry | null {
  const forced = forcedTier(ctx.pity);
  if (ctx.uid && sparkGuaranteeActive(ctx.uid)) {
    return pickFromTier(entries, "ssr", spotlightId) ?? weightedPick(entries);
  }
  if (forced === "ur") return pickFromTier(entries, "ur", spotlightId) ?? weightedPick(entries);
  if (forced === "ssr") return pickFromTier(entries, "ssr", spotlightId) ?? weightedPick(entries);
  if (ctx.uid && srFloorGuaranteeActive(ctx.uid)) {
    return pickSrPlus(entries, spotlightId) ?? weightedPick(entries);
  }
  return weightedPick(entries);
}

/** Computes approximate tier percentages from current available stock. */
export function effectiveRates(
  featuredCategory: string | null = null,
  spotlightCharacterId: string | null = null,
): Record<string, number> {
  const index = loadIndex();
  const ctx = buildContext(null, index, featuredCategory);
  const entries = buildEntries(index, availableSlots(), featuredCategory, spotlightCharacterId, ctx);
  const total = entries.reduce((a, e) => a + e.weight, 0);
  if (total === 0) return { slotCount: 0 };

  const byTier: Record<string, number> = {};
  for (const e of entries) byTier[e.tier] = (byTier[e.tier] ?? 0) + e.weight;
  const out: Record<string, number> = { slotCount: entries.length };
  for (const [tier, w] of Object.entries(byTier)) out[tier] = Math.round((w / total) * 10000) / 100;
  return out;
}

/**
 * Pick from current stock (Pool.pick/3). When `uid` is supplied, applies the
 * full per-user welfare + chase weighting and guarantee-aware selection; the
 * returned tier is what should be fed back into recordWelfarePull. Does not
 * consume stock (the caller's claimInstance does that).
 */
export function pick(
  featuredCategory: string | null = null,
  spotlightCharacterId: string | null = null,
  uid: string | null = null,
  allowedCharacterIds: Set<string> | null = null,
): { characterId: string; variation: Variation; tier: RarityTier } | null {
  const index = loadIndex();
  let slots = availableSlots();
  if (allowedCharacterIds && allowedCharacterIds.size > 0) {
    slots = slots.filter(([characterId]) => allowedCharacterIds.has(characterId));
  }
  if (slots.length === 0) return null;
  const ctx = buildContext(uid, index, featuredCategory);
  const entries = buildEntries(index, slots, featuredCategory, spotlightCharacterId, ctx);
  const entry = selectEntry(entries, ctx, spotlightCharacterId);
  if (!entry) return null;
  return { characterId: entry.characterId, variation: entry.variation, tier: entry.tier };
}

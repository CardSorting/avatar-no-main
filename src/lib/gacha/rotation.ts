import { loadIndex, portraitUrl } from "./catalog";
import { availableSlots, characterRemaining, characterCapacityOf } from "./stock";
import { rateTable, effectiveRates } from "./pool";
import type { BannerCharacter, CategoryMeta, RotationBanner } from "../types";

/**
 * Character collection catalog for the Forge.
 * Port of backend/lib/avatar_backend/gacha/rotation.ex.
 *
 * All collections are always visible. Sold-out cases stay in the catalog with
 * a sold-out status; pulls are only allowed from collections with stock.
 */

function stockPercent(remaining: number, capacity: number): number {
  if (capacity === 0) return 0.0;
  return Math.round((remaining / capacity) * 1000) / 10;
}

function stockLabel(remaining: number, capacity: number): string {
  if (remaining === 0) return `Case empty \u00b7 0 of ${capacity} cards`;
  return `${remaining} of ${capacity} cards left`;
}

function poolSlotsLabel(n: number): string {
  if (n === 0) return "No cards left in the pool";
  if (n === 1) return "1 card left in the pool";
  return `${n} cards left in the pool`;
}

function pullStatusLabel(liveCount: number, totalCount: number, totalSlots: number): string {
  if (liveCount > 0 && totalSlots > 0) return `${liveCount} of ${totalCount} collections have stock`;
  if (totalSlots > 0) return "All collections are sold out";
  return "Every sealed case has been fully opened";
}

function categoryLabel(categories: CategoryMeta[], id: string | null): string | null {
  if (!id) return null;
  return categories.find((c) => c.id === id)?.name ?? id;
}

/** Returns the full collection catalog with stock status (Rotation.current_banner/0). */
export function currentBanner(): RotationBanner {
  const index = loadIndex();
  const categories = index.categories;

  const roster: BannerCharacter[] = index.characters
    .slice()
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((character) => {
      const remaining = characterRemaining(character.id);
      const capacity = characterCapacityOf(character.id);
      const exhausted = remaining === 0;
      return {
        id: character.id,
        name: character.name,
        category: character.category,
        categoryLabel: categoryLabel(categories, character.category) ?? undefined,
        imageUrl: portraitUrl(character),
        remaining,
        capacity,
        exhausted,
        stockLabel: stockLabel(remaining, capacity),
        stockPercent: stockPercent(remaining, capacity),
        status: exhausted ? "sold_out" : "live",
        statusLabel: exhausted ? "Sold out" : "Available",
      };
    });

  const activeIds = roster.filter((c) => !c.exhausted).map((c) => c.id);
  const liveCount = activeIds.length;
  const totalSlots = availableSlots().length;
  const spotlight = roster.find((c) => !c.exhausted) ?? roster[0] ?? null;
  const rates = rateTable();

  return {
    headline: "Character Collections",
    subheadline:
      "Browse every sealed case in the catalog. Open packs from any collection with stock remaining.",
    featuredCategory: spotlight?.category ?? null,
    featuredCategoryLabel: spotlight ? categoryLabel(categories, spotlight.category) : null,
    spotlightCharacterId: spotlight?.id ?? null,
    spotlightCharacterName: spotlight?.name ?? null,
    cycleIndex: 0,
    cycleTotal: 1,
    cycleLabel: "All collections",
    perCycle: roster.length,
    rosterSize: roster.length,
    secondsRemaining: 0,
    activeCharacterIds: activeIds,
    characters: roster,
    pullSummary: {
      liveCollections: liveCount,
      featuredCollections: roster.length,
      featuredSlots: totalSlots,
      canPull: liveCount > 0 && totalSlots > 0,
      statusLabel: pullStatusLabel(liveCount, roster.length, totalSlots),
      oddsLabel:
        totalSlots === 0
          ? "No cards left in the pool"
          : `Weighted rates: ${rates.label} \u00b7 Spotlight rate-up on ${
              spotlight?.name ?? "featured collections"
            } \u00b7 SR+ floor every 10 pulls \u00b7 Spark SSR every 10 pulls`,
      rateTable: rates,
    },
    poolSummary: {
      featuredSlots: totalSlots,
      featuredSlotsLabel: poolSlotsLabel(totalSlots),
    },
    rateTable: rates,
  };
}

/** Character ids eligible for pulls (Rotation.active_character_ids/0). */
export function activeCharacterIds(): Set<string> {
  return new Set(currentBanner().activeCharacterIds);
}

export { effectiveRates };

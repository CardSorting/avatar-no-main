import { loadIndex, teasePortraitUrl } from "./catalog";
import { availableSlots, characterRemaining, characterCapacityOf } from "./stock";
import { rateTable, effectiveRates } from "./pool";
import { ensureRotationTicker } from "./rotation-ticker";
import {
  ROTATION_DURATION_SECONDS,
  ROTATION_EPOCH_SECONDS,
  ROTATION_PER_CYCLE,
} from "./rotation-config";
import type { BannerCharacter, CatalogIndex, CategoryMeta, RotationBanner, RotationScheduleEntry, TimeRemaining } from "../types";

/**
 * Featured banner rotation — 3 characters per category cycle on a fixed timer.
 * Port of legacy Elixir gacha/rotation.ex + RotationTicker.
 */

type BannerStatus = "featured" | "up_next" | "waiting" | "sold_out";

interface ScheduleEntry {
  categoryId: string;
  categoryLabel: string;
  characterIds: string[];
}

let scheduleCache: ScheduleEntry[] | null = null;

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

function categoryLabel(categories: CategoryMeta[], id: string | null): string | null {
  if (!id) return null;
  return categories.find((c) => c.id === id)?.name ?? id;
}

function formatTimeRemaining(totalSeconds: number): TimeRemaining {
  const seconds = Math.max(0, totalSeconds);
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;

  const parts: string[] = [];
  if (days > 0) parts.push(`${days}d`);
  if (hours > 0 || days > 0) parts.push(`${hours}h`);
  parts.push(`${minutes}m`);

  const compactLabel = [hours + days * 24, minutes, secs]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");

  return {
    days,
    hours,
    minutes,
    seconds: secs,
    label: parts.join(" "),
    compactLabel,
  };
}

function buildSchedule(index: CatalogIndex): ScheduleEntry[] {
  const categories = index.categories.filter((c) => c.collection).sort((a, b) => a.id.localeCompare(b.id));
  const schedule: ScheduleEntry[] = [];

  for (const cat of categories) {
    const ids = index.characters
      .filter((c) => c.category === cat.id)
      .sort((a, b) => a.id.localeCompare(b.id))
      .map((c) => c.id);

    for (let i = 0; i < ids.length; i += ROTATION_PER_CYCLE) {
      const chunk = ids.slice(i, i + ROTATION_PER_CYCLE);
      if (chunk.length > 0) {
        schedule.push({ categoryId: cat.id, categoryLabel: cat.name, characterIds: chunk });
      }
    }
  }

  if (schedule.length === 0) {
    const allIds = index.characters.sort((a, b) => a.id.localeCompare(b.id)).map((c) => c.id);
    for (let i = 0; i < allIds.length; i += ROTATION_PER_CYCLE) {
      const chunk = allIds.slice(i, i + ROTATION_PER_CYCLE);
      if (chunk.length > 0) {
        schedule.push({ categoryId: "all", categoryLabel: "All collections", characterIds: chunk });
      }
    }
  }

  return schedule;
}

function getSchedule(index: CatalogIndex): ScheduleEntry[] {
  if (!scheduleCache) scheduleCache = buildSchedule(index);
  return scheduleCache;
}

function rosterCharacter(
  character: CatalogIndex["characters"][number],
  categories: CategoryMeta[],
): BannerCharacter {
  const remaining = characterRemaining(character.id);
  const capacity = characterCapacityOf(character.id);
  const exhausted = remaining === 0;
  return {
    id: character.id,
    name: character.name,
    category: character.category,
    categoryLabel: categoryLabel(categories, character.category) ?? undefined,
    imageUrl: teasePortraitUrl(character),
    remaining,
    capacity,
    exhausted,
    stockLabel: stockLabel(remaining, capacity),
    stockPercent: stockPercent(remaining, capacity),
    status: exhausted ? "sold_out" : "live",
    statusLabel: exhausted ? "Sold out" : "Available",
  };
}

function withBannerStatus(
  character: BannerCharacter,
  status: BannerStatus,
): BannerCharacter {
  const labels: Record<BannerStatus, string> = {
    featured: "Featured now",
    up_next: "Up next",
    waiting: "Later rotation",
    sold_out: "Sold out",
  };
  return {
    ...character,
    bannerStatus: status,
    bannerStatusLabel: labels[status],
    featuredNow: status === "featured",
  };
}

function buildSchedulePreview(
  schedule: ScheduleEntry[],
  cycleIndex: number,
  roster: BannerCharacter[],
  count = 5,
): RotationScheduleEntry[] {
  if (schedule.length === 0) return [];
  const preview: RotationScheduleEntry[] = [];
  for (let i = 0; i < Math.min(count, schedule.length); i++) {
    const idx = (cycleIndex + i) % schedule.length;
    const entry = schedule[idx];
    if (!entry) continue;
    const characterNames = entry.characterIds
      .map((id) => roster.find((c) => c.id === id)?.name)
      .filter((n): n is string => !!n);
    preview.push({
      cycleNumber: idx + 1,
      categoryLabel: entry.categoryLabel,
      characterNames,
      status: i === 0 ? "live" : i === 1 ? "up_next" : "later",
    });
  }
  return preview;
}

function pullStatusLabel(
  featuredLive: number,
  featuredCount: number,
  featuredSlots: number,
  offRotationSlots: number,
): string {
  if (featuredSlots > 0) {
    return `${featuredLive} of ${featuredCount} featured collections have stock`;
  }
  if (offRotationSlots > 0) {
    return `Featured cases empty \u2014 ${offRotationSlots.toLocaleString()} cards remain off-banner`;
  }
  if (featuredLive > 0) return `${featuredLive} featured collections have stock`;
  return "Every sealed case has been fully opened";
}

/** Returns the featured banner with rotation schedule (Rotation.current_banner/0). */
export function currentBanner(): RotationBanner {
  ensureRotationTicker();

  const index = loadIndex();
  const categories = index.categories;
  const schedule = getSchedule(index);
  const scheduleLen = Math.max(schedule.length, 1);

  const now = Math.floor(Date.now() / 1000);
  const globalIndex = Math.floor((now - ROTATION_EPOCH_SECONDS) / ROTATION_DURATION_SECONDS);
  const cycleIndex = ((globalIndex % scheduleLen) + scheduleLen) % scheduleLen;
  const cycleStartsAt = ROTATION_EPOCH_SECONDS + globalIndex * ROTATION_DURATION_SECONDS;
  const cycleEndsAt = cycleStartsAt + ROTATION_DURATION_SECONDS;
  const secondsRemaining = Math.max(0, cycleEndsAt - now);

  const current = schedule[cycleIndex] ?? schedule[0];
  const next = schedule[(cycleIndex + 1) % scheduleLen] ?? schedule[0];

  const featuredIds = new Set(current?.characterIds ?? []);
  const upcomingIds = new Set(next?.characterIds ?? []);
  const roster = index.characters
    .slice()
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((c) => rosterCharacter(c, categories));

  const featured = (current?.characterIds ?? [])
    .map((id) => roster.find((c) => c.id === id))
    .filter((c): c is BannerCharacter => !!c)
    .map((c) => withBannerStatus(c, c.exhausted ? "sold_out" : "featured"));

  const upcoming = (next?.characterIds ?? [])
    .map((id) => roster.find((c) => c.id === id))
    .filter((c): c is BannerCharacter => !!c)
    .map((c) => withBannerStatus(c, c.exhausted ? "sold_out" : "up_next"));

  const activeCharacterIds = featured.filter((c) => !c.exhausted).map((c) => c.id);
  const spotlight =
    featured.find((c) => !c.exhausted) ??
    roster.find((c) => !c.exhausted && featuredIds.has(c.id)) ??
    featured[0] ??
    null;

  const allSlots = availableSlots();
  const featuredSlots = allSlots.filter(([cid]) => featuredIds.has(cid)).length;
  const offRotationSlots = allSlots.filter(([cid]) => !featuredIds.has(cid)).length;
  const rates = rateTable();

  const canPull = featuredSlots > 0;
  const rotationExhausted = featuredSlots === 0 && offRotationSlots > 0;
  const bannerEffectiveRates = effectiveRates(
    current?.categoryId ?? null,
    spotlight?.id ?? null,
  );

  return {
    headline: current?.categoryLabel ?? "Featured banner",
    subheadline: `${ROTATION_PER_CYCLE} collections rotate every ${formatDurationLabel(ROTATION_DURATION_SECONDS)}`,
    featuredCategory: current?.categoryId ?? null,
    featuredCategoryLabel: current?.categoryLabel ?? null,
    spotlightCharacterId: spotlight?.id ?? null,
    spotlightCharacterName: spotlight?.name ?? null,
    cycleIndex: cycleIndex + 1,
    cycleTotal: scheduleLen,
    cycleLabel: `Cycle ${cycleIndex + 1} of ${scheduleLen}`,
    perCycle: ROTATION_PER_CYCLE,
    rosterSize: roster.length,
    secondsRemaining,
    cycleStartsAt,
    cycleEndsAt,
    cycleDurationSeconds: ROTATION_DURATION_SECONDS,
    timeRemaining: formatTimeRemaining(secondsRemaining),
    schedulePreview: buildSchedulePreview(schedule, cycleIndex, roster),
    effectiveRates: bannerEffectiveRates,
    activeCharacterIds,
    featured,
    upcoming,
    characters: roster.map((c) => {
      if (featuredIds.has(c.id)) return withBannerStatus(c, c.exhausted ? "sold_out" : "featured");
      if (upcomingIds.has(c.id)) return withBannerStatus(c, c.exhausted ? "sold_out" : "up_next");
      return withBannerStatus(c, c.exhausted ? "sold_out" : "waiting");
    }),
    pullSummary: {
      liveCollections: activeCharacterIds.length,
      featuredCollections: featured.length,
      featuredSlots,
      canPull,
      rotationExhausted,
      statusLabel: pullStatusLabel(activeCharacterIds.length, featured.length, featuredSlots, offRotationSlots),
      oddsLabel:
        featuredSlots === 0
          ? rotationExhausted
            ? `${offRotationSlots.toLocaleString()} cards remain off-banner \u2014 wait for the next banner or browse all cases`
            : "No cards left in the pool"
          : `Weighted rates: ${rates.label} \u00b7 Spotlight rate-up on ${
              spotlight?.name ?? "featured collections"
            } \u00b7 SR+ floor every 10 pulls \u00b7 Spark SSR every 10 pulls`,
      rateTable: rates,
    },
    poolSummary: {
      featuredSlots,
      featuredSlotsLabel: poolSlotsLabel(featuredSlots),
      offRotationSlots,
      offRotationSlotsLabel: poolSlotsLabel(offRotationSlots),
    },
    rateTable: rates,
  };
}

function formatDurationLabel(seconds: number): string {
  if (seconds >= 86400) return `${Math.round(seconds / 86400)}h`;
  if (seconds >= 3600) return `${Math.round(seconds / 3600)}h`;
  if (seconds >= 60) return `${Math.round(seconds / 60)}m`;
  return `${seconds}s`;
}

/** Character ids eligible for featured pulls (Rotation.active_character_ids/0). */
export function activeCharacterIds(): Set<string> {
  return new Set(currentBanner().activeCharacterIds);
}

/** Resets cached schedule (tests / catalog hot reload). */
export function resetRotationScheduleCache(): void {
  scheduleCache = null;
}

export { effectiveRates };

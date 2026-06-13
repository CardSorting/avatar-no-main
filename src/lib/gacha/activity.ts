import { loadIndex, portraitUrl } from "./catalog";
import { availableSlots, characterRemaining, characterCapacityOf } from "./stock";
import { activeCharacterIds } from "./rotation";
import { broadcast, topics } from "../events/bus";
import type { LiveStats, RecentPull } from "../types";

/**
 * Community pull activity feed + live counters.
 * Port of backend/lib/avatar_backend/gacha/activity.ex.
 *
 * The Elixir version is an in-memory ring buffer fed by PubSub broadcasts when
 * users open packs. In this Node port we keep a process-level ring buffer that
 * is appended to by the forge pull flow (see app/api/forge/pull). On a cold
 * start with no pulls yet, the feed is empty (the UI handles the empty state).
 */

const MAX_PULLS = 50;
let ring: RecentPull[] = [];
let pullsToday = 0;

function timeAgoLabel(iso: string): string {
  const then = new Date(iso).getTime();
  const secs = Math.max(0, Math.floor((Date.now() - then) / 1000));
  if (secs < 60) return `${secs}s ago`;
  const mins = Math.floor(secs / 60);
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

/** Records a community pull (called by the forge pull flow). */
export function recordPull(entry: Omit<RecentPull, "timeAgoLabel">): void {
  const pull = { ...entry, timeAgoLabel: timeAgoLabel(entry.collectedAt) };
  ring = [pull, ...ring].slice(0, MAX_PULLS);
  pullsToday += 1;
  // Broadcast to discovery surfaces (Gacha.Broadcasts.pull_collected/1).
  broadcast(topics.gachaActivity(), "pull_collected", { pull, stats: liveStats() });
}

/** Recent community pulls for discovery feeds (Activity.recent_pulls/1). */
export function recentPulls(limit = 12): RecentPull[] {
  return ring.slice(0, limit).map((p) => ({ ...p, timeAgoLabel: timeAgoLabel(p.collectedAt) }));
}

/** Live counters for landing + forge surfaces (Activity.live_stats/0). */
export function liveStats(): LiveStats {
  const index = loadIndex();
  let totalCards = 0;
  let cardsRemaining = 0;
  for (const c of index.characters) {
    cardsRemaining += characterRemaining(c.id);
    totalCards += characterCapacityOf(c.id);
  }
  return {
    cardsRemaining,
    totalCards,
    characters: index.characters.length,
    featuredLive: activeCharacterIds().size,
    pullsToday,
  };
}

// capacity helper kept local to avoid a circular import surface

export { availableSlots, portraitUrl };

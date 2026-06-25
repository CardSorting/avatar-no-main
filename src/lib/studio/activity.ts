import { broadcast, topics } from "../events/bus";
import type { RecentMint } from "./types";

/**
 * Studio community activity feed.
 * Mirrors gacha/activity.ts — ring buffer + realtime broadcasts.
 */

const MAX_MINTS = 50;
let ring: RecentMint[] = [];
let mintsToday = 0;

function timeAgoLabel(iso: string): string {
  const secs = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (secs < 60) return `${secs}s ago`;
  const mins = Math.floor(secs / 60);
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

export function recordMint(entry: Omit<RecentMint, "timeAgoLabel">): void {
  const mint: RecentMint = { ...entry, timeAgoLabel: timeAgoLabel(entry.mintedAt) };
  ring = [mint, ...ring].slice(0, MAX_MINTS);
  mintsToday += 1;
  broadcast(topics.studioActivity(), "mint_recorded", { mint, mintsToday });
  broadcast(topics.studioCollection(entry.collectionId), "mint_recorded", { mint });
}

export function recentMints(limit = 12): RecentMint[] {
  return ring.slice(0, limit).map((m) => ({ ...m, timeAgoLabel: timeAgoLabel(m.mintedAt) }));
}

export function studioMintsToday(): number {
  return mintsToday;
}

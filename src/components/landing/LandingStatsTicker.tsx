"use client";

import { useState } from "react";
import { useEventStream, type StreamEvent } from "@/hooks/useEventStream";
import { useBannerCountdown } from "@/hooks/useBannerCountdown";
import type { LiveStats } from "@/lib/types";

interface TickerItem {
  id: string;
  label: string;
}

function buildItems(
  stats: LiveStats,
  banner?: { categoryLabel: string | null; countdown: string },
): TickerItem[] {
  const poolPct =
    stats.totalCards > 0 ? Math.round((stats.cardsRemaining / stats.totalCards) * 1000) / 10 : 0;

  const items: TickerItem[] = [
    { id: "featured", label: `${stats.featuredLive.toLocaleString()} featured collections live` },
  ];

  if (banner?.categoryLabel) {
    items.push({ id: "banner", label: `Banner: ${banner.categoryLabel}` });
  }
  if (banner?.countdown) {
    items.push({ id: "reset", label: `Rotation in ${banner.countdown}` });
  }

  items.push(
    { id: "pool", label: `${stats.cardsRemaining.toLocaleString()} cards in pool (${poolPct}%)` },
    { id: "today", label: `${stats.pullsToday.toLocaleString()} pulls today` },
  );

  return items;
}

/** Live stats marquee with banner rotation context. */
export function LandingStatsTicker({
  initialStats,
  cycleEndsAt,
  initialSeconds,
  categoryLabel,
}: {
  initialStats: LiveStats;
  cycleEndsAt: number;
  initialSeconds: number;
  categoryLabel: string | null;
}) {
  const [stats, setStats] = useState(initialStats);
  const { timeRemaining } = useBannerCountdown(cycleEndsAt, initialSeconds);
  const items = buildItems(stats, { categoryLabel, countdown: timeRemaining.compactLabel });

  useEventStream(["gacha:activity", "gacha:rotation"], (e: StreamEvent) => {
    if (e.event === "pull_collected") {
      const next = (e.payload as { stats?: LiveStats })?.stats;
      if (next) setStats(next);
    }
  });

  const loop = [...items, ...items];

  return (
    <div className="relative overflow-hidden border-b border-edge bg-panel/80">
      <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-16 bg-gradient-to-r from-panel/80 to-transparent" />
      <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-16 bg-gradient-to-l from-panel/80 to-transparent" />
      <div className="flex items-center gap-3 px-4 py-2.5">
        <span className="relative flex shrink-0 items-center gap-2 rounded-full border border-neon/30 bg-neon/10 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-neonSoft">
          <span className="relative flex h-1.5 w-1.5">
            <span className="absolute inline-flex h-full w-full motion-safe:animate-ping rounded-full bg-neon opacity-60" />
            <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-neon" />
          </span>
          Live
        </span>
        <div className="landing-marquee min-w-0 flex-1">
          <div className="landing-marquee-track flex w-max gap-8 motion-reduce:animate-none">
            {loop.map((item, i) => (
              <span key={`${item.id}-${i}`} className="whitespace-nowrap text-xs text-gray-400">
                {item.label}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

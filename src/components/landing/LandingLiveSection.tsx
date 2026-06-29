"use client";

import Link from "@/components/Link";
import { LiveActivityFeed } from "@/components/LiveActivityFeed";
import { useState } from "react";
import type { LiveStats, RarityTier } from "@/lib/types";
import { LandingSectionHeader } from "./LandingSectionHeader";

interface PullSeed {
  id: string;
  displayName: string;
  imageUrl: string | null;
  timeAgoLabel: string;
  tier?: RarityTier;
  featuredPull?: boolean;
}

/** Live community feed with SSE connection status — Top Shot / gacha home pattern. */
export function LandingLiveSection({
  initialPulls,
  initialStats,
}: {
  initialPulls: PullSeed[];
  initialStats: LiveStats;
}) {
  const [pullsToday, setPullsToday] = useState(initialStats.pullsToday);

  return (
    <section id="live" className="scroll-mt-28 mt-14">
      <LandingSectionHeader
        eyebrow="Community"
        title="Live pulls"
        description="Watch packs open across the Forge in real time—same feed as authenticated players."
        action={{ href: "/forge", label: "Join the Forge" }}
      />

      <div className="rounded-2xl border border-edge bg-panel p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs text-gray-500">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-neon opacity-50" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-neon" />
            </span>
            Streaming community activity
          </div>
          {pullsToday > 0 && (
            <span className="text-xs tabular-nums text-gray-500">{pullsToday.toLocaleString()} pulls today</span>
          )}
        </div>

        {initialPulls.length === 0 ? (
          <div className="rounded-xl border border-dashed border-edge bg-ink/30 px-6 py-10 text-center">
            <p className="text-sm text-gray-400">No pulls yet — be the first to open a pack.</p>
            <Link
              href="/forge"
              className="mt-4 inline-flex rounded-lg bg-neon px-4 py-2 text-sm font-medium text-white hover:bg-neonSoft"
            >
              Open the Forge
            </Link>
          </div>
        ) : (
          <LiveActivityFeed
            initial={initialPulls}
            variant="landing"
            onStatsUpdate={(stats) => setPullsToday(stats.pullsToday)}
          />
        )}
      </div>
    </section>
  );
}

"use client";

import { PortraitImage } from "@/components/PortraitImage";
import { useState } from "react";
import { useEventStream, type StreamEvent } from "@/hooks/useEventStream";
import { TierChip } from "./TierChip";
import { StreamConnectionIndicator } from "./StreamConnectionIndicator";
import type { LiveStats, RarityTier } from "@/lib/types";

interface Pull {
  id: string;
  displayName: string;
  imageUrl: string | null;
  timeAgoLabel: string;
  tier?: RarityTier;
  featuredPull?: boolean;
}

const TIER_RING: Record<RarityTier, string> = {
  ur: "ring-ur/50 shadow-[0_0_20px_-4px_rgba(255,92,168,0.5)]",
  ssr: "ring-ssr/50 shadow-[0_0_20px_-4px_rgba(255,179,71,0.45)]",
  sr: "ring-sr/40",
  r: "ring-edge",
};

/**
 * Live community pull feed. Seeds from server-rendered recent pulls and
 * prepends new ones streamed over SSE (gacha:activity / "pull_collected").
 */
export function LiveActivityFeed({
  initial,
  variant = "default",
  onStatsUpdate,
}: {
  initial: Pull[];
  variant?: "default" | "landing";
  onStatsUpdate?: (stats: LiveStats) => void;
}) {
  const [pulls, setPulls] = useState<Pull[]>(initial);
  const [highlightId, setHighlightId] = useState<string | null>(null);

  const connectionStatus = useEventStream(["gacha:activity"], (e: StreamEvent) => {
    if (e.event !== "pull_collected") return;
    const payload = e.payload as { pull?: Pull; stats?: LiveStats };
    const pull = payload?.pull;
    const stats = payload?.stats;
    if (stats) onStatsUpdate?.(stats);
    if (!pull) return;
    setPulls((prev) => {
      if (prev.some((p) => p.id === pull.id)) return prev;
      return [pull, ...prev].slice(0, variant === "landing" ? 8 : 12);
    });
    setHighlightId(pull.id);
    window.setTimeout(() => setHighlightId(null), 1200);
  });

  if (pulls.length === 0) {
    return <p className="text-sm text-gray-500">No pulls yet — be the first to open a pack.</p>;
  }

  if (variant === "landing") {
    return (
      <>
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {pulls.map((p) => (
            <li
              key={p.id}
              className={`flex items-center gap-3 rounded-xl border bg-ink/40 p-3 transition-all duration-500 ${
                highlightId === p.id
                  ? "animate-pulse border-neon/60 bg-neon/5"
                  : "border-edge hover:border-neon/40"
              }`}
            >
              <div
                className={`relative h-14 w-14 shrink-0 overflow-hidden rounded-lg bg-panelMuted ring-2 ${
                  p.tier ? TIER_RING[p.tier] : "ring-edge"
                }`}
              >
                {p.imageUrl && (
                  <PortraitImage
                    src={p.imageUrl}
                    alt=""
                    sizes="56px"
                    className="object-cover"
                  />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  {p.tier && <TierChip tier={p.tier} />}
                  {p.featuredPull && (
                    <span className="rounded-full bg-neon/20 px-1.5 py-0.5 text-[10px] font-semibold text-neonSoft">
                      Banner
                    </span>
                  )}
                  <p className="truncate text-sm font-medium text-white">{p.displayName}</p>
                </div>
                <p className="mt-0.5 text-[11px] text-gray-500">{p.timeAgoLabel}</p>
              </div>
            </li>
          ))}
        </ul>
        <div className="mt-3">
          <StreamConnectionIndicator status={connectionStatus} />
        </div>
      </>
    );
  }

  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
      {pulls.map((p) => (
        <li
          key={p.id}
          className={`flex items-center gap-3 rounded-lg border bg-panel p-2 transition ${
            highlightId === p.id ? "border-neon/60" : "border-edge"
          }`}
        >
          <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded-md bg-panelMuted">
            {p.imageUrl && (
              <PortraitImage src={p.imageUrl} alt="" sizes="40px" className="object-cover" />
            )}
          </div>
          <div className="min-w-0">
            <p className="truncate text-xs font-medium text-white">{p.displayName}</p>
            <p className="text-[11px] text-gray-500">{p.timeAgoLabel}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}

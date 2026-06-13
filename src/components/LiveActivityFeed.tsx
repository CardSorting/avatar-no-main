"use client";

import { useState } from "react";
import Image from "next/image";
import { useEventStream, type StreamEvent } from "@/hooks/useEventStream";

interface Pull {
  id: string;
  displayName: string;
  imageUrl: string | null;
  timeAgoLabel: string;
  tier?: string;
}

/**
 * Live community pull feed. Seeds from server-rendered recent pulls and
 * prepends new ones streamed over SSE (gacha:activity / "pull_collected").
 * Replaces the LiveView activity subscription.
 */
export function LiveActivityFeed({ initial }: { initial: Pull[] }) {
  const [pulls, setPulls] = useState<Pull[]>(initial);

  useEventStream(["gacha:activity"], (e: StreamEvent) => {
    if (e.event !== "pull_collected") return;
    const pull = (e.payload as { pull?: Pull })?.pull;
    if (!pull) return;
    setPulls((prev) => {
      if (prev.some((p) => p.id === pull.id)) return prev;
      return [pull, ...prev].slice(0, 12);
    });
  });

  if (pulls.length === 0) {
    return <p className="text-sm text-gray-500">No pulls yet — be the first to open a pack.</p>;
  }

  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
      {pulls.map((p) => (
        <li key={p.id} className="flex items-center gap-3 rounded-lg border border-edge bg-panel p-2">
          <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded-md bg-panelMuted">
            {p.imageUrl && <Image src={p.imageUrl} alt="" fill unoptimized className="object-cover" />}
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

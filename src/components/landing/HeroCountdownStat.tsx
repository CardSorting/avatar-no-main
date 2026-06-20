"use client";

import { useBannerCountdown } from "@/hooks/useBannerCountdown";

/** Live-updating banner countdown stat for the hero grid. */
export function HeroCountdownStat({
  cycleEndsAt,
  initialSeconds,
}: {
  cycleEndsAt: number;
  initialSeconds: number;
}) {
  const { timeRemaining } = useBannerCountdown(cycleEndsAt, initialSeconds);

  return (
    <div className="rounded-lg border border-neon/25 bg-neon/5 px-3 py-2.5">
      <dt className="text-[10px] uppercase tracking-wide text-neonSoft">Banner resets</dt>
      <dd className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-white" aria-live="polite">
        {timeRemaining.compactLabel}
      </dd>
    </div>
  );
}

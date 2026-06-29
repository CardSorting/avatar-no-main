"use client";

import { useEffect, useState } from "react";
import type { TimeRemaining } from "@/lib/types";

/** Client-side countdown from unix cycle end. */
export function useBannerCountdown(cycleEndsAt: number, initialSeconds: number) {
  const [endsAt, setEndsAt] = useState(cycleEndsAt);
  const [remaining, setRemaining] = useState(initialSeconds);

  useEffect(() => {
    const tick = () => setRemaining(Math.max(0, endsAt - Math.floor(Date.now() / 1000)));
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [endsAt]);

  return { remaining, timeRemaining: formatTimeRemaining(remaining) };
}

export function formatTimeRemaining(totalSeconds: number): TimeRemaining {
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

  return { days, hours, minutes, seconds: secs, label: parts.join(" "), compactLabel };
}

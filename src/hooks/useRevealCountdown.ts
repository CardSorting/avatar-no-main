"use client";

import { useEffect, useRef, useState } from "react";

const DEFAULT_SECONDS = 5;

/**
 * Theatrical pack-opening countdown. Starts once when the pack is torn open.
 * Skips immediately when generation is already done (even mid-countdown).
 */
export function useRevealCountdown(
  opened: boolean,
  skipCountdown: boolean,
  estimatedWaitTime: number | null,
): number {
  const [countdown, setCountdown] = useState(0);
  const wasOpenedRef = useRef(false);

  useEffect(() => {
    if (opened && !wasOpenedRef.current) {
      setCountdown(skipCountdown ? 0 : (estimatedWaitTime ?? DEFAULT_SECONDS));
    }
    wasOpenedRef.current = opened;
  }, [opened, skipCountdown, estimatedWaitTime]);

  useEffect(() => {
    if (opened && skipCountdown) {
      setCountdown(0);
    }
  }, [opened, skipCountdown]);

  useEffect(() => {
    if (!opened || countdown <= 0) return;
    const timer = window.setInterval(() => {
      setCountdown((prev) => Math.max(prev - 1, 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [opened, countdown]);

  return countdown;
}

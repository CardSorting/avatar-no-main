"use client";

import { useEffect, useRef, useState } from "react";
import { REVEAL_COUNTDOWN_SECONDS } from "@/lib/batches/client/constants";

/**
 * Theatrical pack-opening countdown. Starts once when the pack is torn open.
 * Skips immediately when generation is already done (even mid-countdown).
 *
 * Uses a fixed reveal duration — not orchestrator queue ETA (that belongs in status copy).
 */
export function useRevealCountdown(opened: boolean, skipCountdown: boolean): number {
  const [countdown, setCountdown] = useState(0);
  const wasOpenedRef = useRef(false);

  useEffect(() => {
    if (opened && !wasOpenedRef.current) {
      setCountdown(skipCountdown ? 0 : REVEAL_COUNTDOWN_SECONDS);
    }
    wasOpenedRef.current = opened;
  }, [opened, skipCountdown]);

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

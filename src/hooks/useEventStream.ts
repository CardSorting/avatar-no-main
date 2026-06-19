"use client";

import { useEffect, useRef } from "react";

export interface StreamEvent {
  event: string;
  topic: string;
  payload: unknown;
  at: number;
}

/**
 * Subscribes to server-sent events for the given topics and invokes `onEvent`
 * for each. Replaces the Phoenix Channel client / LiveView socket.
 *
 * EventSource auto-reconnects, so this is resilient to transient drops. The
 * connection is torn down (and re-established) whenever the topic list changes.
 */
export function useEventStream(
  topicList: string[],
  onEvent: (e: StreamEvent) => void,
  enabled = true,
): void {
  // Keep the latest callback without retriggering the effect.
  const cbRef = useRef(onEvent);
  cbRef.current = onEvent;

  const key = topicList.slice().sort().join(",");

  useEffect(() => {
    if (!enabled || key === "") return;
    const url = `/api/events/stream?topics=${encodeURIComponent(key)}`;
    const es = new EventSource(url);

    // Each SSE frame names the domain event; we listen generically by also
    // handling the default "message" plus a known event set. Since the event
    // name is dynamic, attach a catch-all via addEventListener on common names
    // and fall back to onmessage.
    const handler = (ev: MessageEvent) => {
      try {
        const data = JSON.parse(ev.data) as { topic: string; payload: unknown; at: number };
        cbRef.current({ event: ev.type, topic: data.topic, payload: data.payload, at: data.at });
      } catch {
        /* ignore malformed frame */
      }
    };

    // Known event names emitted by the server (batch orchestration, gacha, marketplace).
    const eventNames = [
      "message",
      "generation_started",
      "generation_completed",
      "generation_failed",
      "avatar_started",
      "avatar_completed",
      "avatar_failed",
      "avatar_queued",
      "batch_started",
      "batch_progress",
      "batch_completed",
      "batch_failed",
      "batch_cancelled",
      "collection_tier_completed",
      "pull_collected",
      "bid_placed",
      "outbid",
      "listing_first_bid",
      "settled",
      "collectible_acquired",
      "collectible_sold",
      "listing_created",
      "listing_cancelled",
      "cancelled",
    ];
    for (const name of eventNames) es.addEventListener(name, handler as EventListener);

    return () => {
      for (const name of eventNames) es.removeEventListener(name, handler as EventListener);
      es.close();
    };
  }, [key, enabled]);
}

"use client";

import { useEffect, useRef, useState } from "react";
import { subscribeSseTopics } from "@/lib/batches/client/sse-multiplexer";
import type { StreamConnectionStatus, SseFrame } from "@/lib/batches/client/sse-connection";

export interface StreamEvent {
  event: string;
  topic: string;
  payload: unknown;
  at: number;
}

export type { StreamConnectionStatus };

export { isTerminalBatchStreamEvent } from "@/lib/batches/client/stream-events";

export interface UseEventStreamOptions {
  enabled?: boolean;
  /** Called on EventSource open (including reconnects) for REST reconciliation. */
  onReconnect?: () => void;
  onConnectionChange?: (status: StreamConnectionStatus) => void;
}

/**
 * Subscribes to server-sent events via the global SSE multiplexer.
 */
export function useEventStream(
  topicList: string[],
  onEvent: (e: StreamEvent) => void,
  options: UseEventStreamOptions = {},
): StreamConnectionStatus {
  const { enabled = true, onReconnect, onConnectionChange } = options;

  const cbRef = useRef(onEvent);
  cbRef.current = onEvent;

  const reconnectRef = useRef(onReconnect);
  reconnectRef.current = onReconnect;

  const connectionRef = useRef(onConnectionChange);
  connectionRef.current = onConnectionChange;

  const [connectionStatus, setConnectionStatus] = useState<StreamConnectionStatus>("idle");
  const topics = topicList.slice().sort();

  useEffect(() => {
    if (!enabled || topics.length === 0) {
      setConnectionStatus("idle");
      connectionRef.current?.("idle");
      return;
    }

    const unsubscribe = subscribeSseTopics(
      topics,
      (frame: SseFrame) => cbRef.current(frame),
      {
        onStatus: (status) => {
          setConnectionStatus(status);
          connectionRef.current?.(status);
        },
        onReconnect: () => reconnectRef.current?.(),
      },
    );

    return () => {
      unsubscribe();
      setConnectionStatus("idle");
      connectionRef.current?.("idle");
    };
  }, [topics.join(","), enabled]);

  return connectionStatus;
}

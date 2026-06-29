import { BATCH_SSE_EVENT_NAMES } from "./stream-events";
import {
  ResilientSseConnection,
  type SseFrame,
  type StreamConnectionStatus,
} from "./sse-connection";

/** All named SSE events the app may emit (batch + gacha + marketplace). */
export const APP_SSE_EVENT_NAMES = [
  "message",
  ...BATCH_SSE_EVENT_NAMES,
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
] as const;

const REBUILD_DEBOUNCE_MS = 50;

type FrameHandler = (frame: SseFrame) => void;

interface MultiplexerSubscription {
  id: number;
  topics: string[];
  onFrame: FrameHandler;
  onStatus?: (status: StreamConnectionStatus) => void;
  onReconnect?: () => void;
}

/**
 * Singleton SSE multiplexer — one EventSource for all app topics (Apollo/Relay-style).
 * Reference-counts topics and routes frames to subscribers by `frame.topic`.
 */
declare global {
  interface Window {
    __sseMultiplexer?: SseMultiplexer;
  }
}

class SseMultiplexer {
  private static instance: SseMultiplexer | null = null;

  private conn: ResilientSseConnection | null = null;
  private activeKey = "";
  private topicRefCount = new Map<string, number>();
  private subscriptions = new Map<number, MultiplexerSubscription>();
  private nextId = 1;
  private status: StreamConnectionStatus = "idle";
  private rebuildTimer: ReturnType<typeof setTimeout> | undefined;
  private deferredCleanupTimer: ReturnType<typeof setTimeout> | undefined;

  static get(): SseMultiplexer {
    if (typeof window !== "undefined") {
      if (!window.__sseMultiplexer) {
        window.__sseMultiplexer = new SseMultiplexer();
      }
      return window.__sseMultiplexer;
    }
    if (!SseMultiplexer.instance) {
      SseMultiplexer.instance = new SseMultiplexer();
    }
    return SseMultiplexer.instance;
  }

  subscribe(
    topics: string[],
    onFrame: FrameHandler,
    options: {
      onStatus?: (status: StreamConnectionStatus) => void;
      onReconnect?: () => void;
    } = {},
  ): () => void {
    const id = this.nextId++;
    const sub: MultiplexerSubscription = { id, topics, onFrame, ...options };
    this.subscriptions.set(id, sub);

    for (const topic of topics) {
      this.topicRefCount.set(topic, (this.topicRefCount.get(topic) ?? 0) + 1);
    }

    options.onStatus?.(this.status);
    this.scheduleRebuild();

    return () => {
      const existing = this.subscriptions.get(id);
      if (!existing) return;
      this.subscriptions.delete(id);
      for (const topic of existing.topics) {
        const next = (this.topicRefCount.get(topic) ?? 1) - 1;
        if (next <= 0) this.topicRefCount.delete(topic);
        else this.topicRefCount.set(topic, next);
      }
      this.scheduleRebuild();
    };
  }

  private activeTopicsKey(): string {
    return [...this.topicRefCount.keys()].sort().join(",");
  }

  private reconnectTimer: ReturnType<typeof setTimeout> | undefined;

  private setStatus(status: StreamConnectionStatus): void {
    this.status = status;
    for (const sub of this.subscriptions.values()) {
      sub.onStatus?.(status);
    }
  }

  private dispatchFrame(frame: SseFrame): void {
    for (const sub of this.subscriptions.values()) {
      if (sub.topics.includes(frame.topic)) {
        sub.onFrame(frame);
      }
    }
  }

  private scheduleRebuild(): void {
    if (this.rebuildTimer) clearTimeout(this.rebuildTimer);
    this.rebuildTimer = setTimeout(() => {
      this.rebuildTimer = undefined;
      this.rebuildConnectionNow();
    }, REBUILD_DEBOUNCE_MS);
  }

  private rebuildConnectionNow(): void {
    const targetTopics = [...this.topicRefCount.keys()].sort();
    const key = targetTopics.join(",");

    if (key === this.activeKey && this.conn) {
      if (this.deferredCleanupTimer) {
        clearTimeout(this.deferredCleanupTimer);
        this.deferredCleanupTimer = undefined;
      }
      return;
    }

    if (!key) {
      this.activeKey = "";
      this.conn?.disconnect();
      this.conn = null;
      this.setStatus("idle");
      if (this.deferredCleanupTimer) {
        clearTimeout(this.deferredCleanupTimer);
        this.deferredCleanupTimer = undefined;
      }
      return;
    }

    // Optimization: If the new subscription is a subset of the currently active connection's topics,
    // we can reuse the existing connection to receive the events without reconnecting immediately.
    // We defer actual teardown/cleanup by 5s to handle rapid navigation cycles.
    if (this.conn && this.activeKey) {
      const activeTopics = this.activeKey.split(",");
      const isSubset = targetTopics.every((t) => activeTopics.includes(t));
      if (isSubset) {
        if (this.deferredCleanupTimer) clearTimeout(this.deferredCleanupTimer);
        this.deferredCleanupTimer = setTimeout(() => {
          this.deferredCleanupTimer = undefined;
          this.rebuildConnectionForcefully(key, targetTopics);
        }, 5000);
        return;
      }
    }

    this.rebuildConnectionForcefully(key, targetTopics);
  }

  private rebuildConnectionForcefully(key: string, targetTopics: string[]): void {
    if (this.deferredCleanupTimer) {
      clearTimeout(this.deferredCleanupTimer);
      this.deferredCleanupTimer = undefined;
    }

    this.conn?.disconnect();
    this.conn = null;
    this.activeKey = key;

    this.conn = new ResilientSseConnection(
      key,
      APP_SSE_EVENT_NAMES,
      (frame) => this.dispatchFrame(frame),
      (status) => {
        this.setStatus(status);
        if (status === "connected") {
          if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
          this.reconnectTimer = setTimeout(() => {
            this.reconnectTimer = undefined;
            for (const sub of this.subscriptions.values()) {
              sub.onReconnect?.();
            }
          }, 150);
        }
      },
    );
    this.conn.connect();
  }
}

export function subscribeSseTopics(
  topics: string[],
  onFrame: FrameHandler,
  options?: {
    onStatus?: (status: StreamConnectionStatus) => void;
    onReconnect?: () => void;
  },
): () => void {
  if (typeof window === "undefined" || topics.length === 0) {
    return () => {};
  }
  return SseMultiplexer.get().subscribe(topics, onFrame, options);
}

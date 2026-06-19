import {
  SSE_RECONNECT_BASE_MS,
  SSE_RECONNECT_MAX_MS,
} from "./constants";

export type StreamConnectionStatus = "idle" | "connecting" | "connected" | "disconnected";

export interface SseFrame {
  event: string;
  topic: string;
  payload: unknown;
  at: number;
}

function reconnectDelayMs(attempt: number): number {
  const exp = Math.min(SSE_RECONNECT_BASE_MS * 2 ** attempt, SSE_RECONNECT_MAX_MS);
  return exp + Math.floor(Math.random() * 500);
}

/**
 * Resilient EventSource wrapper with exponential backoff + jitter.
 * Shared by batch subscriptions and generic topic hooks.
 */
export class ResilientSseConnection {
  private es: EventSource | null = null;
  private retryAttempt = 0;
  private retryTimer: ReturnType<typeof setTimeout> | undefined;
  private cancelled = false;
  private status: StreamConnectionStatus = "idle";

  constructor(
    private readonly topicsKey: string,
    private readonly eventNames: readonly string[],
    private readonly onFrame: (frame: SseFrame) => void,
    private readonly onStatusChange: (status: StreamConnectionStatus) => void,
    private readonly onReconnect?: () => void,
  ) {}

  getStatus(): StreamConnectionStatus {
    return this.status;
  }

  connect(): void {
    this.cancelled = false;
    this.open();
  }

  disconnect(): void {
    this.cancelled = true;
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.closeSource();
    this.setStatus("idle");
  }

  private setStatus(next: StreamConnectionStatus): void {
    this.status = next;
    this.onStatusChange(next);
  }

  private handler = (ev: MessageEvent) => {
    try {
      const data = JSON.parse(ev.data) as { topic: string; payload: unknown; at: number };
      this.onFrame({ event: ev.type, topic: data.topic, payload: data.payload, at: data.at });
    } catch {
      /* ignore malformed frame */
    }
  };

  private attachListeners(source: EventSource): void {
    for (const name of this.eventNames) {
      source.addEventListener(name, this.handler as EventListener);
    }
  }

  private detachListeners(source: EventSource): void {
    for (const name of this.eventNames) {
      source.removeEventListener(name, this.handler as EventListener);
    }
  }

  private closeSource(): void {
    if (!this.es) return;
    this.detachListeners(this.es);
    this.es.close();
    this.es = null;
  }

  private open(): void {
    if (this.cancelled) return;

    this.setStatus("connecting");

    const url = `/api/events/stream?topics=${encodeURIComponent(this.topicsKey)}`;
    this.es = new EventSource(url);
    this.attachListeners(this.es);

    this.es.onopen = () => {
      this.retryAttempt = 0;
      this.setStatus("connected");
      this.onReconnect?.();
    };

    this.es.onerror = () => {
      this.setStatus("disconnected");
      this.closeSource();
      if (this.cancelled) return;
      const delay = reconnectDelayMs(this.retryAttempt);
      this.retryAttempt += 1;
      this.retryTimer = setTimeout(() => this.open(), delay);
    };
  }
}

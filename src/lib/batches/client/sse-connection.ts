import { CLIENT_CONFIG } from "@/lib/client/config";

export type StreamConnectionStatus = "idle" | "connecting" | "connected" | "disconnected";

export interface SseFrame {
  event: string;
  topic: string;
  payload: unknown;
  at: number;
}

function reconnectDelayMs(attempt: number): number {
  const exp = Math.min(
    CLIENT_CONFIG.sse.reconnectBaseMs * 2 ** attempt,
    CLIENT_CONFIG.sse.reconnectMaxMs,
  );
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
  private loadListener: (() => void) | null = null;
  private pendingConnectTimer: ReturnType<typeof setTimeout> | undefined;
  private hasConnected = false;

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
    this.cleanupPendingConnect();

    if (typeof window !== "undefined") {
      if (document.readyState === "complete" || document.readyState === "interactive") {
        this.open();
      } else {
        const handleInteractive = () => {
          this.cleanupPendingConnect();
          this.open();
        };
        this.loadListener = handleInteractive;
        window.addEventListener("DOMContentLoaded", handleInteractive);
        window.addEventListener("load", handleInteractive);
        // Safety fallback in case event is delayed by external assets or blocking scripts
        this.pendingConnectTimer = setTimeout(() => {
          this.cleanupPendingConnect();
          this.open();
        }, 500);
      }
    } else {
      this.open();
    }
  }

  disconnect(): void {
    this.cancelled = true;
    this.cleanupPendingConnect();
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.closeSource();
    this.setStatus("idle");
  }

  private cleanupPendingConnect(): void {
    if (this.loadListener) {
      window.removeEventListener("DOMContentLoaded", this.loadListener);
      window.removeEventListener("load", this.loadListener);
      this.loadListener = null;
    }
    if (this.pendingConnectTimer) {
      clearTimeout(this.pendingConnectTimer);
      this.pendingConnectTimer = undefined;
    }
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
      if (this.hasConnected) {
        this.onReconnect?.();
      } else {
        this.hasConnected = true;
      }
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

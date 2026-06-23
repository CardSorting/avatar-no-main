"use client";

import { useEffect, useMemo, useSyncExternalStore } from "react";
import { BatchFetchError, fetchBatchGenerationState } from "./api";
import {
  BATCH_POLL_MS_CONNECTED,
  BATCH_POLL_MS_DISCONNECTED,
  BATCH_COMPLETED_NO_IMAGE_MAX_POLLS,
} from "./constants";
import { clearImagePreloadCache } from "./image-preload-cache";
import {
  broadcastBatchSnapshotAcrossTabs,
  invalidateBatchAcrossTabs,
  onBatchSyncAcrossTabs,
} from "./cross-tab-sync";
import { subscribeSseTopics } from "./sse-multiplexer";
import type { StreamConnectionStatus } from "./sse-connection";
import {
  isBatchGenerating,
  isBatchTerminal,
  isTerminalBatchStreamEvent,
  reconcileBatchGenerationState,
  reduceBatchGenerationState,
  shouldTrackBatchGeneration,
  type BatchGenerationState,
} from "./stream-events";
import { batchTopic } from "./topics";

export interface BatchGenerationSnapshot extends BatchGenerationState {
  fetchError: string | null;
  connectionStatus: StreamConnectionStatus;
  isOffline: boolean;
}

type StreamPayload = Record<string, unknown>;

function initialFingerprint(initial: BatchGenerationState): string {
  return `${initial.status}|${initial.imageUrl ?? ""}|${initial.progress ?? ""}|${initial.error ?? ""}`;
}

function sseEventKey(event: string, at: number, payload: StreamPayload): string {
  const jobId = typeof payload.id === "string" ? payload.id : "";
  const imageUrl = typeof payload.imageUrl === "string" ? payload.imageUrl : "";
  const progress = payload.progress ?? "";
  return `${event}:${at}:${jobId}:${imageUrl}:${progress}`;
}

class BatchGenerationSubscription {
  private listeners = new Set<() => void>();
  private refCount = 0;
  private enabled = true;
  private sseCleanup: (() => void) | undefined;
  private pollTimer: ReturnType<typeof setInterval> | undefined;
  private inflightRefresh: Promise<void> | null = null;
  private abortController: AbortController | undefined;
  private visibilityCleanup: (() => void) | undefined;
  private networkCleanup: (() => void) | undefined;
  private crossTabCleanup: (() => void) | undefined;
  private lastEventKey: string | null = null;
  private transportActive = false;
  private completedNoImagePolls = 0;

  private state: BatchGenerationState;
  fetchError: string | null = null;
  connectionStatus: StreamConnectionStatus = "idle";
  isOffline = false;
  private snapshot: BatchGenerationSnapshot;

  constructor(
    readonly batchId: string,
    initial: BatchGenerationState,
  ) {
    this.state = initial;
    this.snapshot = this.buildSnapshot();
  }

  private buildSnapshot(): BatchGenerationSnapshot {
    return {
      ...this.state,
      fetchError: this.fetchError,
      connectionStatus: this.connectionStatus,
      isOffline: this.isOffline,
    };
  }

  private notify(): void {
    this.snapshot = this.buildSnapshot();
    for (const listener of this.listeners) listener();
  }

  /** Stripe-style: invalidate peers immediately; broadcast authoritative snapshot after REST. */
  private syncTabsAfterRest(wasTerminal: boolean): void {
    if (!wasTerminal && isBatchTerminal(this.state.status)) {
      invalidateBatchAcrossTabs(this.batchId);
      broadcastBatchSnapshotAcrossTabs(this.batchId, this.state);
    }
  }

  getSnapshot(): BatchGenerationSnapshot {
    return this.snapshot;
  }

  subscribe(listener: () => void): () => void {
    this.refCount += 1;
    this.listeners.add(listener);
    if (this.refCount === 1) this.startTransport();

    return () => {
      this.listeners.delete(listener);
      this.refCount -= 1;
      if (this.refCount === 0) {
        this.stopTransport();
        subscriptions.delete(this.batchId);
      }
    };
  }

  reset(initial: BatchGenerationState): void {
    const nextKey = initialFingerprint(initial);
    const prevKey = initialFingerprint(this.state);
    const unchanged = nextKey === prevKey && this.fetchError === null;
    this.state = initial;
    this.fetchError = null;
    this.lastEventKey = null;
    this.completedNoImagePolls = 0;
    if (unchanged) return;
    this.notify();
    if (this.refCount > 0) {
      this.stopTransport();
      if (this.shouldTrack()) this.startTransport();
    }
  }

  setEnabled(enabled: boolean): void {
    if (this.enabled === enabled) return;
    this.enabled = enabled;
    if (this.refCount === 0) return;
    if (this.shouldTrack()) this.startTransport();
    else this.stopTransport();
  }

  private shouldTrack(): boolean {
    if (!shouldTrackBatchGeneration(this.state, this.enabled)) return false;
    if (
      this.state.status === "completed" &&
      !this.state.imageUrl &&
      this.completedNoImagePolls >= BATCH_COMPLETED_NO_IMAGE_MAX_POLLS
    ) {
      return false;
    }
    return true;
  }

  private startTransport(): void {
    if (!this.shouldTrack() || this.transportActive) return;
    this.transportActive = true;

    this.isOffline = typeof navigator !== "undefined" && !navigator.onLine;
    void this.refresh();
    this.startSse();
    this.startPolling();
    this.bindVisibilityHandlers();
    this.bindNetworkHandlers();
    if (!this.crossTabCleanup) {
      this.crossTabCleanup = onBatchSyncAcrossTabs(this.batchId, {
        onRefresh: () => void this.refresh({ force: true }),
        onSnapshot: (snapshot) => {
          this.state = reconcileBatchGenerationState(this.state, snapshot);
          this.fetchError = null;
          this.notify();
          if (!this.shouldTrack()) this.stopTransport();
        },
      });
    }
  }

  private stopTransport(): void {
    this.transportActive = false;
    this.sseCleanup?.();
    this.sseCleanup = undefined;
    this.pausePolling();
    this.visibilityCleanup?.();
    this.visibilityCleanup = undefined;
    this.networkCleanup?.();
    this.networkCleanup = undefined;
    this.crossTabCleanup?.();
    this.crossTabCleanup = undefined;
    this.abortController?.abort();
    this.abortController = undefined;
    this.connectionStatus = "idle";
    this.isOffline = false;
    this.notify();
  }

  private startSse(): void {
    if (this.sseCleanup) return;

    this.sseCleanup = subscribeSseTopics(
      [batchTopic(this.batchId)],
      (frame) => this.handleFrame(frame.event, frame.payload, frame.at),
      {
        onStatus: (status) => {
          this.connectionStatus = this.isOffline ? "disconnected" : status;
          this.notify();
          this.restartPolling();
        },
        onReconnect: () => void this.refresh({ force: true }),
      },
    );
  }

  private pollMs(): number {
    return this.connectionStatus === "connected"
      ? BATCH_POLL_MS_CONNECTED
      : BATCH_POLL_MS_DISCONNECTED;
  }

  private startPolling(): void {
    if (this.pollTimer || this.isOffline) return;
    this.pollTimer = setInterval(() => void this.refresh(), this.pollMs());
  }

  private pausePolling(): void {
    if (!this.pollTimer) return;
    clearInterval(this.pollTimer);
    this.pollTimer = undefined;
  }

  private restartPolling(): void {
    this.pausePolling();
    if (this.refCount > 0 && this.shouldTrack() && !this.isOffline) this.startPolling();
  }

  private bindVisibilityHandlers(): void {
    this.visibilityCleanup?.();

    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        void this.refresh();
        if (this.shouldTrack() && !this.pollTimer && !this.isOffline) this.startPolling();
      } else {
        this.pausePolling();
      }
    };

    window.addEventListener("focus", onVisibility);
    document.addEventListener("visibilitychange", onVisibility);
    this.visibilityCleanup = () => {
      window.removeEventListener("focus", onVisibility);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }

  private bindNetworkHandlers(): void {
    this.networkCleanup?.();

    const onOnline = () => {
      this.isOffline = false;
      this.notify();
      void this.refresh({ force: true });
      if (this.shouldTrack() && !this.pollTimer) this.startPolling();
    };

    const onOffline = () => {
      this.isOffline = true;
      this.connectionStatus = "disconnected";
      this.pausePolling();
      this.notify();
    };

    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    this.networkCleanup = () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }

  private handleFrame(event: string, payload: unknown, at: number): void {
    const body = (payload ?? {}) as StreamPayload;
    const eventKey = sseEventKey(event, at, body);
    if (eventKey === this.lastEventKey) return;
    this.lastEventKey = eventKey;

    const wasTerminal = isBatchTerminal(this.state.status);
    const prevImageUrl = this.state.imageUrl;

    this.state = reduceBatchGenerationState(this.state, event, body);
    this.notify();

    if (isTerminalBatchStreamEvent(event)) {
      invalidateBatchAcrossTabs(this.batchId);
      void this.refresh({ force: true }).then(() => {
        if (isBatchTerminal(this.state.status)) {
          broadcastBatchSnapshotAcrossTabs(this.batchId, this.state);
        }
      });
    } else {
      this.syncTabsAfterRest(wasTerminal);
    }

    if (this.state.imageUrl && this.state.imageUrl !== prevImageUrl) {
      if (prevImageUrl) clearImagePreloadCache(prevImageUrl);
    }

    if (!this.shouldTrack()) this.stopTransport();
  }

  refresh = async (options: { force?: boolean } = {}): Promise<void> => {
    const needsFollowUp =
      options.force || this.shouldTrack() || (isBatchTerminal(this.state.status) && !this.state.imageUrl);

    if (this.inflightRefresh) {
      await this.inflightRefresh;
      if (!needsFollowUp) return;
    }

    this.abortController?.abort();
    const controller = new AbortController();
    this.abortController = controller;

    this.inflightRefresh = (async () => {
      try {
        const wasTerminal = isBatchTerminal(this.state.status);
        const prevImageUrl = this.state.imageUrl;
        const incoming = await fetchBatchGenerationState(this.batchId, controller.signal);
        if (controller.signal.aborted) return;
        if (incoming.imageUrl && incoming.imageUrl !== prevImageUrl && prevImageUrl) {
          clearImagePreloadCache(prevImageUrl);
        }
        this.state = reconcileBatchGenerationState(this.state, incoming);
        this.fetchError = null;
        if (this.state.status === "completed" && !this.state.imageUrl) {
          this.completedNoImagePolls += 1;
        } else {
          this.completedNoImagePolls = 0;
        }
        this.notify();
        this.syncTabsAfterRest(wasTerminal);
        if (!this.shouldTrack()) this.stopTransport();
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
        if (!controller.signal.aborted) {
          if (err instanceof BatchFetchError) {
            this.fetchError = err.status === 404 ? "Batch not found." : err.message;
          } else {
            this.fetchError = "Could not refresh generation status.";
          }
          this.notify();
        }
      } finally {
        if (this.abortController === controller) this.abortController = undefined;
        this.inflightRefresh = null;
      }
    })();

    await this.inflightRefresh;
  };
}

const subscriptions = new Map<string, BatchGenerationSubscription>();

function getSubscription(batchId: string, initial: BatchGenerationState): BatchGenerationSubscription {
  let sub = subscriptions.get(batchId);
  if (!sub) {
    sub = new BatchGenerationSubscription(batchId, initial);
    subscriptions.set(batchId, sub);
  }
  return sub;
}

function idleSnapshot(initial: BatchGenerationState): BatchGenerationSnapshot {
  return {
    ...initial,
    fetchError: null,
    connectionStatus: "idle",
    isOffline: false,
    progress: initial.progress ?? null,
  };
}

export interface BatchGenerationStoreView extends BatchGenerationSnapshot {
  isDone: boolean;
  isGenerating: boolean;
  refresh: () => Promise<void>;
}

/**
 * Shared batch generation subscription (useSyncExternalStore).
 * One multiplexed SSE connection + poll loop per batchId.
 */
export function useBatchGenerationStore(
  batchId: string | null,
  initial: BatchGenerationState,
  enabled: boolean,
): BatchGenerationStoreView {
  const sub = batchId ? getSubscription(batchId, initial) : null;
  const initialKey = initialFingerprint(initial);

  const serverSnapshot = useMemo(() => idleSnapshot(initial), [batchId, initialKey]);

  useEffect(() => {
    if (!batchId) return;
    getSubscription(batchId, initial).reset(initial);
  }, [batchId, initialKey, initial]);

  useEffect(() => {
    sub?.setEnabled(enabled);
  }, [sub, enabled]);

  const snapshot = useSyncExternalStore(
    (onStoreChange) => sub?.subscribe(onStoreChange) ?? (() => {}),
    () => sub?.getSnapshot() ?? idleSnapshot(initial),
    () => serverSnapshot,
  );

  const active = Boolean(batchId && enabled);

  return {
    ...snapshot,
    isDone: active ? isBatchTerminal(snapshot.status) : false,
    isGenerating: active ? isBatchGenerating(snapshot.status) : false,
    refresh: () => {
      if (snapshot.imageUrl) clearImagePreloadCache(snapshot.imageUrl);
      return sub?.refresh({ force: true }) ?? Promise.resolve();
    },
  };
}

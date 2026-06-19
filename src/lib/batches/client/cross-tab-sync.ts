/**
 * Cross-tab batch sync (BroadcastChannel).
 * Mirrors TanStack Query's broadcastQueryClient — snapshots on terminal, invalidate otherwise.
 */

import type { BatchGenerationState } from "./stream-events";

const CHANNEL_NAME = "galx:batch-sync";

type SyncListener = {
  onRefresh: () => void;
  onSnapshot?: (state: BatchGenerationState) => void;
};

type SyncMessage =
  | { type: "invalidate"; batchId: string; at: number }
  | { type: "snapshot"; batchId: string; state: BatchGenerationState; at: number };

let channel: BroadcastChannel | null | undefined;
const listenersByBatch = new Map<string, Set<SyncListener>>();

function getChannel(): BroadcastChannel | null {
  if (channel !== undefined) return channel;
  if (typeof window === "undefined" || typeof BroadcastChannel === "undefined") {
    channel = null;
    return null;
  }
  channel = new BroadcastChannel(CHANNEL_NAME);
  channel.onmessage = (event: MessageEvent<SyncMessage>) => {
    const data = event.data;
    if (!data?.batchId) return;
    const listeners = listenersByBatch.get(data.batchId);
    if (!listeners) return;

    if (data.type === "snapshot") {
      for (const listener of listeners) {
        listener.onSnapshot?.(data.state);
      }
      return;
    }

    for (const listener of listeners) {
      listener.onRefresh();
    }
  };
  return channel;
}

/** Notify other tabs to REST-refresh the same batch. */
export function invalidateBatchAcrossTabs(batchId: string): void {
  getChannel()?.postMessage({ type: "invalidate", batchId, at: Date.now() });
}

/** Push full generation state to other tabs (instant terminal sync). */
export function broadcastBatchSnapshotAcrossTabs(
  batchId: string,
  state: BatchGenerationState,
): void {
  getChannel()?.postMessage({ type: "snapshot", batchId, state, at: Date.now() });
}

/** Subscribe to cross-tab batch sync for a batch. */
export function onBatchSyncAcrossTabs(batchId: string, listener: SyncListener): () => void {
  if (!getChannel()) return () => {};

  let listeners = listenersByBatch.get(batchId);
  if (!listeners) {
    listeners = new Set();
    listenersByBatch.set(batchId, listeners);
  }
  listeners.add(listener);

  return () => {
    listeners!.delete(listener);
    if (listeners!.size === 0) listenersByBatch.delete(batchId);
  };
}

/** @deprecated Use onBatchSyncAcrossTabs */
export function onBatchInvalidatedAcrossTabs(batchId: string, onRefresh: () => void): () => void {
  return onBatchSyncAcrossTabs(batchId, { onRefresh });
}

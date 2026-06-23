"use client";

import { useMemo } from "react";
import { useBatchGenerationStore } from "@/lib/batches/client/subscription-store";
import {
  initialBatchGenerationState,
  type BatchGenerationState,
} from "@/lib/batches/client/stream-events";
import type { StreamConnectionStatus } from "@/lib/batches/client/sse-connection";

export type { StreamConnectionStatus };

export interface UseBatchGenerationOptions {
  batchId: string | null;
  initialStatus?: string;
  initialImageUrl?: string | null;
  initialError?: string | null;
  initialEstimatedWaitTime?: number | null;
  initialProgress?: number | null;
  enabled?: boolean;
}

export interface BatchGenerationView extends BatchGenerationState {
  isDone: boolean;
  isGenerating: boolean;
  connectionStatus: StreamConnectionStatus;
  fetchError: string | null;
  isOffline: boolean;
  refresh: () => Promise<void>;
}

/**
 * Live batch generation query: shared SSE + adaptive REST via useSyncExternalStore.
 */
export function useBatchGeneration(options: UseBatchGenerationOptions): BatchGenerationView {
  const {
    batchId,
    initialStatus,
    initialImageUrl,
    initialError,
    initialEstimatedWaitTime,
    initialProgress,
    enabled = true,
  } = options;

  const initial = useMemo(
    () =>
      initialBatchGenerationState({
        status: initialStatus,
        imageUrl: initialImageUrl,
        error: initialError,
        estimatedWaitTime: initialEstimatedWaitTime,
        progress: initialProgress,
      }),
    [initialStatus, initialImageUrl, initialError, initialEstimatedWaitTime, initialProgress],
  );

  return useBatchGenerationStore(batchId, initial, Boolean(enabled && batchId));
}

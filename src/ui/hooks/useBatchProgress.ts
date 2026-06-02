'use client';

/**
 * Subscribes to live progress for a batch over Phoenix Channels.
 *
 * Backfills initial state via the REST endpoint (so late joiners are correct),
 * then applies realtime events from the "batch:{id}" topic. Phoenix remains the
 * single source of truth; this hook only mirrors what it broadcasts.
 */
import { useEffect, useState } from 'react';
import { joinChannel } from '@/src/infrastructure/realtime/socketClient';
import { getBatch, type BatchState } from '@/src/infrastructure/batchApi';

export interface BatchImage {
  jobId: string;
  imageUrl: string;
  prompt?: string;
}

export interface BatchProgressState {
  batch: BatchState | null;
  images: BatchImage[];
  loading: boolean;
  error: string | null;
}

const TERMINAL = new Set(['completed', 'failed', 'cancelled']);
export const DEFAULT_BATCH_IMAGE_PREVIEW_LIMIT = 48;

const trimImages = (images: BatchImage[], maxImages: number) => {
  if (maxImages <= 0) return [];
  return images.length > maxImages ? images.slice(-maxImages) : images;
};

export function useBatchProgress(
  batchId: string | null,
  maxImages = DEFAULT_BATCH_IMAGE_PREVIEW_LIMIT
): BatchProgressState {
  const [state, setState] = useState<BatchProgressState>({
    batch: null,
    images: [],
    loading: Boolean(batchId),
    error: null,
  });

  useEffect(() => {
    if (!batchId) {
      setState((prev) =>
        prev.batch || prev.images.length || prev.loading || prev.error
          ? { batch: null, images: [], loading: false, error: null }
          : prev
      );
      return;
    }

    let active = true;
    let leave = () => {};

    setState({ batch: null, images: [], loading: true, error: null });

    const mergeBatch = (payload: unknown) => {
      if (!active) return;
      setState((prev) => ({ ...prev, batch: { ...(prev.batch ?? {}), ...(payload as BatchState) } }));
    };

    const addImage = (payload: unknown) => {
      if (!active) return;
      const job = payload as { id?: string; jobId?: string; imageUrl?: string; prompt?: string };
      const jobId = job.id ?? job.jobId;
      if (!jobId || !job.imageUrl) return;
      setState((prev) =>
        prev.images.some((image) => image.jobId === jobId)
          ? prev
          : {
              ...prev,
              images: trimImages(
                [...prev.images, { jobId, imageUrl: job.imageUrl!, prompt: job.prompt }],
                maxImages
              ),
            }
      );
    };

    getBatch(batchId)
      .then((batch) => {
        if (!active) return;
        const images: BatchImage[] = (batch.jobs ?? [])
          .filter((job) => job.status === 'completed' && job.imageUrl)
          .map((job) => ({ jobId: job.id, imageUrl: job.imageUrl as string, prompt: job.prompt }));
        setState({ batch, images: trimImages(images, maxImages), loading: false, error: null });
      })
      .catch((error: Error) => {
        if (active) setState((prev) => ({ ...prev, loading: false, error: error.message }));
      });

    joinChannel(`batch:${batchId}`, {
      batch_started: mergeBatch,
      batch_progress: mergeBatch,
      batch_completed: mergeBatch,
      batch_failed: mergeBatch,
      batch_cancelled: mergeBatch,
      avatar_completed: addImage,
    })
      .then((handle) => {
        if (active) leave = handle.leave;
        else handle.leave();
      })
      .catch((error) => console.warn('Batch channel join failed:', error));

    return () => {
      active = false;
      leave();
    };
  }, [batchId, maxImages]);

  // Once the batch reaches a terminal state, surface it as not-loading.
  useEffect(() => {
    if (state.batch && TERMINAL.has(state.batch.status)) {
      setState((prev) => (prev.loading ? { ...prev, loading: false } : prev));
    }
  }, [state.batch]);

  return state;
}

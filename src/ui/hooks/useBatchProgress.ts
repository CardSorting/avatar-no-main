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
  styleId?: string | null;
  styleTier?: number | null;
  gachaTier?: 'ur' | 'ssr' | 'sr' | 'r' | null;
  parentJobId?: string | null;
  collectionId?: string | null;
}

export interface BatchProgressState {
  batch: BatchState | null;
  images: BatchImage[];
  loading: boolean;
  error: string | null;
}

export type BatchLineageDefaults = {
  parentJobId?: string | null;
  collectionId?: string | null;
};

function applyBatchLineageDefaults(
  image: BatchImage,
  defaults?: BatchLineageDefaults
): BatchImage {
  if (!defaults) return image;
  return {
    ...image,
    parentJobId: image.parentJobId ?? defaults.parentJobId ?? null,
    collectionId: image.collectionId ?? defaults.collectionId ?? null,
  };
}

const TERMINAL = new Set(['completed', 'failed', 'cancelled']);
export const DEFAULT_BATCH_IMAGE_PREVIEW_LIMIT = 48;

type BatchJobEvent = {
  id?: string;
  jobId?: string;
  status?: string;
  prompt?: string;
  imageUrl?: string | null;
  styleId?: string | null;
  styleTier?: number | null;
  gachaTier?: 'ur' | 'ssr' | 'sr' | 'r' | null;
  parentJobId?: string | null;
  collectionId?: string | null;
  kind?: 'base' | 'edit';
};

const trimImages = (images: BatchImage[], maxImages: number) => {
  if (maxImages <= 0) return [];
  return images.length > maxImages ? images.slice(-maxImages) : images;
};

function jobEventId(job: BatchJobEvent): string | undefined {
  return job.id ?? job.jobId;
}

function inferParentJobId(job: BatchJobEvent, batch: BatchState | null): string | null {
  if (job.parentJobId) return job.parentJobId;
  if (job.kind !== 'edit' || !batch?.jobs?.length) return null;

  const jobId = jobEventId(job);
  const peer = batch.jobs.find(
    (entry) =>
      entry.id !== jobId &&
      entry.collectionId &&
      entry.collectionId === job.collectionId &&
      !entry.parentJobId
  );
  return peer?.id ?? null;
}

function mergeJobIntoBatch(batch: BatchState | null, job: BatchJobEvent): BatchState | null {
  const jobId = jobEventId(job);
  if (!batch || !jobId) return batch;

  const jobs = [...(batch.jobs ?? [])];
  const index = jobs.findIndex((entry) => entry.id === jobId);
  const merged = {
    ...(index >= 0 ? jobs[index] : { id: jobId, prompt: job.prompt ?? '', imageUrl: null, error: null }),
    id: jobId,
    status: job.status ?? jobs[index]?.status ?? 'running',
    prompt: job.prompt ?? jobs[index]?.prompt ?? '',
    imageUrl: job.imageUrl ?? jobs[index]?.imageUrl ?? null,
    styleId: job.styleId ?? jobs[index]?.styleId ?? null,
    styleTier: job.styleTier ?? jobs[index]?.styleTier ?? null,
    gachaTier: job.gachaTier ?? jobs[index]?.gachaTier ?? null,
    parentJobId: job.parentJobId ?? jobs[index]?.parentJobId ?? null,
    collectionId: job.collectionId ?? jobs[index]?.collectionId ?? null,
    kind: job.kind ?? jobs[index]?.kind,
  };

  if (index >= 0) jobs[index] = merged;
  else jobs.push(merged);

  return { ...batch, jobs };
}

export function useBatchProgress(
  batchId: string | null,
  maxImages = DEFAULT_BATCH_IMAGE_PREVIEW_LIMIT,
  lineageDefaults?: BatchLineageDefaults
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

    const mergeJob = (payload: unknown) => {
      if (!active) return;
      const job = payload as BatchJobEvent;
      setState((prev) => ({ ...prev, batch: mergeJobIntoBatch(prev.batch, job) }));
    };

    const addImage = (payload: unknown) => {
      if (!active) return;
      const job = payload as BatchJobEvent;
      const jobId = jobEventId(job);
      const imageUrl = job.imageUrl;
      if (!jobId || !imageUrl) return;
      setState((prev) => {
        const batch = mergeJobIntoBatch(prev.batch, job);
        const parentJobId = inferParentJobId(job, batch);
        const completedImage = applyBatchLineageDefaults(
          {
            jobId,
            imageUrl,
            prompt: job.prompt,
            styleId: job.styleId ?? null,
            styleTier: job.styleTier ?? null,
            gachaTier: job.gachaTier ?? null,
            parentJobId,
            collectionId: job.collectionId ?? null,
          },
          lineageDefaults
        );
        return {
          ...prev,
          batch,
          images: prev.images.some((image) => image.jobId === jobId)
            ? prev.images
            : trimImages([...prev.images, completedImage], maxImages),
        };
      });
    };

    getBatch(batchId)
      .then((batch) => {
        if (!active) return;
        const images: BatchImage[] = (batch.jobs ?? [])
          .filter((job) => job.status === 'completed' && job.imageUrl)
          .map((job) =>
            applyBatchLineageDefaults(
              {
                jobId: job.id,
                imageUrl: job.imageUrl as string,
                prompt: job.prompt,
                styleId: job.styleId ?? null,
                styleTier: job.styleTier ?? null,
                parentJobId: inferParentJobId(job, batch),
                collectionId: job.collectionId ?? null,
              },
              lineageDefaults
            )
          );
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
      avatar_started: mergeJob,
      avatar_queued: mergeJob,
      avatar_failed: mergeJob,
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
  }, [batchId, maxImages, lineageDefaults?.collectionId, lineageDefaults?.parentJobId]);

  // Once the batch reaches a terminal state, surface it as not-loading.
  useEffect(() => {
    if (state.batch && TERMINAL.has(state.batch.status)) {
      setState((prev) => (prev.loading ? { ...prev, loading: false } : prev));
    }
  }, [state.batch]);

  return state;
}

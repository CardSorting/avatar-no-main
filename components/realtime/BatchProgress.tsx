'use client';

/**
 * Renders live progress for a batch: a progress bar, completed/failed counts,
 * and a grid of generated images as they arrive. All state is driven by the
 * realtime channel via `useBatchProgress` — no polling.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_BATCH_IMAGE_PREVIEW_LIMIT,
  type BatchImage,
  useBatchProgress,
} from '@/src/ui/hooks/useBatchProgress';
import { cancelBatch, type BatchState } from '@/src/infrastructure/batchApi';
import { ManagedImage } from '../ManagedImage';

interface BatchProgressProps {
  batchId: string | null;
  onCancelled?: () => void;
  onImageCompleted?: (image: BatchImage) => void;
  onTerminal?: (batch: BatchState) => void;
}

const PREVIEW_PAGE_SIZE = 12;

export function BatchProgress({ batchId, onCancelled, onImageCompleted, onTerminal }: BatchProgressProps) {
  const { batch, images, loading, error } = useBatchProgress(batchId, DEFAULT_BATCH_IMAGE_PREVIEW_LIMIT);
  const [page, setPage] = useState(1);
  const deliveredImageIdsRef = useRef(new Set<string>());
  const deliveredTerminalIdRef = useRef<string | null>(null);

  const totalPages = Math.max(1, Math.ceil(images.length / PREVIEW_PAGE_SIZE));

  useEffect(() => {
    setPage(totalPages);
  }, [totalPages]);

  const visibleImages = useMemo(() => {
    const start = (page - 1) * PREVIEW_PAGE_SIZE;
    return images.slice(start, start + PREVIEW_PAGE_SIZE);
  }, [images, page]);

  const firstVisible = images.length === 0 ? 0 : (page - 1) * PREVIEW_PAGE_SIZE + 1;
  const lastVisible = Math.min(page * PREVIEW_PAGE_SIZE, images.length);
  const hasMoreCompletedPreviews = batch ? Math.max(0, batch.completedJobs - images.length) : 0;

  useEffect(() => {
    deliveredImageIdsRef.current.clear();
    deliveredTerminalIdRef.current = null;
  }, [batchId]);

  useEffect(() => {
    if (!onImageCompleted) return;
    images.forEach((image) => {
      if (deliveredImageIdsRef.current.has(image.jobId)) return;
      deliveredImageIdsRef.current.add(image.jobId);
      onImageCompleted(image);
    });
  }, [images, onImageCompleted]);

  useEffect(() => {
    if (!batch || !onTerminal) return;
    if (!['completed', 'failed', 'cancelled'].includes(batch.status)) return;
    if (deliveredTerminalIdRef.current === batch.id) return;
    deliveredTerminalIdRef.current = batch.id;
    onTerminal(batch);
  }, [batch, onTerminal]);

  if (!batchId) return null;

  if (error) {
    return <div className="batch-progress batch-progress--error">Could not load batch: {error}</div>;
  }

  if (loading && !batch) {
    return <div className="batch-progress">Starting batch…</div>;
  }

  if (!batch) return null;

  const percent = Math.round((batch.progress ?? 0) * 100);
  const isActive = batch.status === 'pending' || batch.status === 'running';

  const handleCancel = async () => {
    try {
      await cancelBatch(batch.id);
      onCancelled?.();
    } catch (err) {
      console.warn('Cancel failed:', err);
    }
  };

  return (
    <div className="batch-progress" data-status={batch.status}>
      <div className="batch-progress__header">
        <span className="batch-progress__status">{batch.status}</span>
        <span className="batch-progress__count">
          {batch.completedJobs + batch.failedJobs} / {batch.totalJobs}
        </span>
        {isActive && (
          <button type="button" className="batch-progress__cancel" onClick={handleCancel}>
            Cancel
          </button>
        )}
      </div>

      <div className="batch-progress__bar" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
        <div className="batch-progress__bar-fill" style={{ width: `${percent}%` }} />
      </div>

      {batch.failedJobs > 0 && (
        <p className="batch-progress__failed">{batch.failedJobs} failed</p>
      )}

      {images.length > 0 && (
        <div className="batch-progress__previews">
          <div className="batch-progress__preview-header flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-300">Latest previews</p>
              <p className="text-[11px] text-slate-500">
                Showing {firstVisible}-{lastVisible} of {images.length}
                {hasMoreCompletedPreviews > 0 ? ` cached previews, with ${hasMoreCompletedPreviews} older results kept in history` : ''}
              </p>
            </div>

            {totalPages > 1 && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  className="batch-progress__page-button rounded-md border border-slate-700 px-2 py-1 text-xs text-slate-300 disabled:opacity-40"
                  onClick={() => setPage((current) => Math.max(1, current - 1))}
                  disabled={page === 1}
                >
                  Previous
                </button>
                <span className="text-[11px] text-slate-500">
                  {page} / {totalPages}
                </span>
                <button
                  type="button"
                  className="batch-progress__page-button rounded-md border border-slate-700 px-2 py-1 text-xs text-slate-300 disabled:opacity-40"
                  onClick={() => setPage((current) => Math.min(totalPages, current + 1))}
                  disabled={page === totalPages}
                >
                  Next
                </button>
              </div>
            )}
          </div>

          <div className="batch-progress__grid">
            {visibleImages.map((image) => (
              <ManagedImage
                key={image.jobId}
                src={image.imageUrl}
                alt={image.prompt ?? 'Generated avatar'}
                className="h-full w-full object-cover"
                loading="lazy"
                rootMargin="320px"
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

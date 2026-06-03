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
  type BatchLineageDefaults,
  useBatchProgress,
} from '@/src/ui/hooks/useBatchProgress';
import { deriveTierProgress, groupImagesByTier, tierProgressPercent } from '@/src/ui/hooks/collectionProgress';
import { cancelBatch, type BatchState } from '@/src/infrastructure/batchApi';
import { ManagedImage } from '../ManagedImage';

interface BatchProgressProps {
  batchId: string | null;
  lineageDefaults?: BatchLineageDefaults;
  onCancelled?: () => void;
  onImageCompleted?: (image: BatchImage) => void;
  onTerminal?: (batch: BatchState) => void;
}

const PREVIEW_PAGE_SIZE = 12;

export function BatchProgress({
  batchId,
  lineageDefaults,
  onCancelled,
  onImageCompleted,
  onTerminal,
}: BatchProgressProps) {
  const { batch, images, loading, error } = useBatchProgress(
    batchId,
    DEFAULT_BATCH_IMAGE_PREVIEW_LIMIT,
    lineageDefaults
  );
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

  const tierProgress = useMemo(() => deriveTierProgress(batch), [batch]);
  const imagesByTier = useMemo(() => groupImagesByTier(images), [images]);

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

      {tierProgress.length > 0 && (
        <div className="batch-progress__tiers mt-3 space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-300">Collection tiers</p>
          {tierProgress.map((row) => {
            const tierPercent = tierProgressPercent(row);
            const tierImages = imagesByTier.get(row.tier) ?? [];
            return (
              <div key={row.tier} className="rounded-md border border-slate-800 bg-slate-950/40 p-2">
                <div className="mb-1 flex items-center justify-between gap-2 text-[11px] text-slate-400">
                  <span>Tier {row.tier}</span>
                  <span>
                    {row.completed}/{row.total} complete
                    {row.failed > 0 ? ` · ${row.failed} failed` : ''}
                    {row.waiting + row.running > 0 ? ` · ${row.waiting + row.running} queued` : ''}
                    {tierImages.length > 0 ? ` · ${tierImages.length} previews` : ''}
                  </span>
                </div>
                <div className="batch-progress__bar h-1.5" role="progressbar" aria-valuenow={tierPercent} aria-valuemin={0} aria-valuemax={100}>
                  <div className="batch-progress__bar-fill h-full" style={{ width: `${tierPercent}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {images.length > 0 && tierProgress.length > 0 ? (
        <div className="batch-progress__tier-galleries mt-3 space-y-4">
          {tierProgress.map((row) => {
            const tierImages = imagesByTier.get(row.tier) ?? [];
            if (tierImages.length === 0) return null;

            return (
              <section key={row.tier} className="rounded-md border border-slate-800 bg-slate-950/40 p-3">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-300">
                    Tier {row.tier} gallery
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {tierImages.length} preview{tierImages.length === 1 ? '' : 's'} · {row.completed}/{row.total} complete
                  </p>
                </div>
                <div className="batch-progress__grid">
                  {tierImages.map((image) => (
                    <figure key={image.jobId} className="batch-progress__grid-item overflow-hidden rounded-md border border-slate-800">
                      <ManagedImage
                        src={image.imageUrl}
                        alt={image.prompt ?? 'Generated avatar'}
                        className="h-full w-full object-cover"
                        loading="lazy"
                        rootMargin="320px"
                      />
                      {image.styleId && (
                        <figcaption className="truncate px-2 py-1 text-[10px] text-slate-500">
                          {image.styleId}
                        </figcaption>
                      )}
                    </figure>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      ) : null}

      {images.length > 0 && tierProgress.length === 0 && (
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
              <figure key={image.jobId} className="batch-progress__grid-item overflow-hidden rounded-md border border-slate-800">
                <ManagedImage
                  src={image.imageUrl}
                  alt={image.prompt ?? 'Generated avatar'}
                  className="h-full w-full object-cover"
                  loading="lazy"
                  rootMargin="320px"
                />
                {(image.styleTier || image.styleId) && (
                  <figcaption className="truncate px-2 py-1 text-[10px] text-slate-500">
                    {image.styleTier ? `T${image.styleTier}` : 'T1'}
                    {image.styleId ? ` · ${image.styleId}` : ''}
                  </figcaption>
                )}
              </figure>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

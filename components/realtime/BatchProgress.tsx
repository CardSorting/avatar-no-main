'use client';

/**
 * Renders live progress for a batch: a progress bar, completed/failed counts,
 * and a grid of generated images as they arrive. All state is driven by the
 * realtime channel via `useBatchProgress` — no polling.
 */
import { useBatchProgress } from '@/src/ui/hooks/useBatchProgress';
import { cancelBatch } from '@/src/infrastructure/batchApi';

interface BatchProgressProps {
  batchId: string | null;
  onCancelled?: () => void;
}

export function BatchProgress({ batchId, onCancelled }: BatchProgressProps) {
  const { batch, images, loading, error } = useBatchProgress(batchId);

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

      <div className="batch-progress__grid">
        {images.map((image) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={image.jobId} src={image.imageUrl} alt={image.prompt ?? 'Generated avatar'} />
        ))}
      </div>
    </div>
  );
}

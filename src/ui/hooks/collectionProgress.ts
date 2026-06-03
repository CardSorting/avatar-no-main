import type { BatchState } from '@/src/infrastructure/batchApi';
import type { BatchImage } from '@/src/ui/hooks/useBatchProgress';

export interface TierProgressRow {
  tier: number;
  total: number;
  completed: number;
  failed: number;
  waiting: number;
  running: number;
}

export function deriveTierProgress(batch: BatchState | null): TierProgressRow[] {
  const metrics = batch?.collectionMetrics;
  if (!metrics?.tierProgress) return [];

  return Object.entries(metrics.tierProgress)
    .map(([tier, progress]) => ({
      tier: Number(tier),
      total: progress.total,
      completed: progress.completed,
      failed: progress.failed,
      waiting: progress.waiting,
      running: progress.running,
    }))
    .filter((row) => Number.isFinite(row.tier))
    .sort((left, right) => left.tier - right.tier);
}

export function tierProgressPercent(row: TierProgressRow): number {
  if (row.total <= 0) return 0;
  return Math.round(((row.completed + row.failed) / row.total) * 100);
}

export function groupImagesByTier(images: BatchImage[]): Map<number, BatchImage[]> {
  const grouped = new Map<number, BatchImage[]>();

  for (const image of images) {
    const tier = image.styleTier ?? 1;
    const bucket = grouped.get(tier) ?? [];
    bucket.push(image);
    grouped.set(tier, bucket);
  }

  return new Map([...grouped.entries()].sort(([left], [right]) => left - right));
}

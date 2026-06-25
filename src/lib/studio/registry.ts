import type { CreatorShare } from "./types";
import { getCreatorShare, updateCreatorShare } from "./store";

/**
 * Links async mint batches to pending studio shares.
 * Mirrors gacha/registry attachBatch + finalize pattern.
 */

const batchToShare = new Map<string, string>();

export function attachMintBatch(shareId: string, batchId: string): void {
  batchToShare.set(batchId, shareId);
}

export function getShareIdByBatchId(batchId: string): string | undefined {
  return batchToShare.get(batchId);
}

export function detachMintBatch(batchId: string): void {
  batchToShare.delete(batchId);
}

export function getPendingShareByBatchId(batchId: string): CreatorShare | undefined {
  const shareId = batchToShare.get(batchId);
  if (!shareId) return undefined;
  const share = getCreatorShare(shareId);
  return share?.status === "pending" ? share : undefined;
}

export function markShareBatchLinked(shareId: string, batchId: string): CreatorShare | undefined {
  attachMintBatch(shareId, batchId);
  return updateCreatorShare(shareId, { batchId, status: "pending" });
}

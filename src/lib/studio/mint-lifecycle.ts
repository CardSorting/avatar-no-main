import { collectFromUser } from "../credits";
import { recordMint } from "./activity";
import { recordMintHistory } from "./mint-history";
import { shareMinted, collectionGraduated } from "./broadcasts";
import { collectionToMap, formatCredits } from "./presenter";
import { detachMintBatch, getShareIdByBatchId } from "./registry";
import {
  getCreatorShare,
  updateCreatorShare,
  updateCreatorCollection,
  getCreatorCollection,
  reconcileCollectionStatus,
} from "./store";
import { creatorRoyaltyAmount } from "./bonding-curve";
import { syncDiscoveryStats } from "./discovery";
import type { RecentMint } from "./types";

/** Completes a pending async mint after batch generation succeeds. */
export function finalizeStudioMint(
  batchId: string,
  imageUrl: string | null,
  minterName = "Collector",
): boolean {
  const shareId = getShareIdByBatchId(batchId);
  if (!shareId) return false;

  const share = getCreatorShare(shareId);
  if (!share || share.status !== "pending") {
    detachMintBatch(batchId);
    return false;
  }

  const collection = reconcileCollectionStatus(share.collectionId) ?? getCreatorCollection(share.collectionId);
  if (!collection) return false;

  updateCreatorShare(shareId, {
    status: "collected",
    variantImageUrl: imageUrl,
  });

  const updated = updateCreatorCollection(collection.id, {
    mintedVariants: imageUrl
      ? [...collection.mintedVariants, imageUrl].slice(-48)
      : collection.mintedVariants,
  });

  if (updated && isGraduatedActive(updated)) {
    const graduated = updateCreatorCollection(updated.id, {
      status: "graduated",
      graduatedAt: updated.graduatedAt ?? new Date().toISOString(),
    });
    if (graduated) collectionGraduated(graduated);
  }

  const finalShare = getCreatorShare(shareId)!;
  const mintEntry: Omit<RecentMint, "timeAgoLabel"> = {
    id: finalShare.id,
    collectionId: collection.id,
    collectionTitle: collection.title,
    coverImageUrl: collection.coverImageUrl,
    minterName,
    mintPrice: finalShare.mintPrice,
    mintPriceLabel: formatCredits(finalShare.mintPrice),
    shareIndex: finalShare.shareIndex,
    variantImageUrl: imageUrl,
    mintedAt: new Date().toISOString(),
  };
  recordMint(mintEntry);
  recordMintHistory({
    collectionId: collection.id,
    shareId: finalShare.id,
    shareIndex: finalShare.shareIndex,
    mintPrice: finalShare.mintPrice,
    minterId: finalShare.ownerId,
    minterName,
    mintedAt: mintEntry.mintedAt,
  });

  if (updated) {
    shareMinted(collectionToMap(updated), finalShare, { ...mintEntry, timeAgoLabel: "Just now" });
    syncDiscoveryStats(updated);
  }

  detachMintBatch(batchId);
  return true;
}

function isGraduatedActive(c: { sharesSold: number; sharesCap: number; status: string }): boolean {
  return c.sharesSold >= c.sharesCap && c.status !== "graduated";
}

/** Rolls back a failed async mint: refund buyer and release slot. */
export function failStudioMint(batchId: string): boolean {
  const shareId = getShareIdByBatchId(batchId);
  if (!shareId) return false;

  const share = getCreatorShare(shareId);
  if (!share || share.status !== "pending") {
    detachMintBatch(batchId);
    return false;
  }

  const collection = getCreatorCollection(share.collectionId);
  if (!collection) return false;

  const royalty = creatorRoyaltyAmount(share.mintPrice);
  if (royalty > 0) {
    collectFromUser(collection.creatorId, royalty, {
      txId: `studio_royalty_clawback:${share.requestId ?? batchId}`,
      reason: "studio_mint_failed_clawback",
      collectionId: collection.id,
    });
  }

  updateCreatorShare(shareId, { status: "failed" });
  updateCreatorCollection(collection.id, {
    sharesSold: Math.max(0, collection.sharesSold - 1),
    nextShareIndex: collection.nextShareIndex,
    marketCapCredits: Math.max(0, collection.marketCapCredits - share.mintPrice),
    creatorEarningsCredits: Math.max(0, collection.creatorEarningsCredits - royalty),
  });

  detachMintBatch(batchId);
  return true;
}

/** Claw back creator royalty when a share is sold back. */
export function clawbackRoyaltyOnSell(
  creatorId: string,
  mintPrice: number,
  sellRequestId: string,
  collectionId: string,
): void {
  const royalty = creatorRoyaltyAmount(mintPrice);
  if (royalty <= 0) return;
  collectFromUser(creatorId, royalty, {
    txId: `studio_royalty_clawback:${sellRequestId}`,
    reason: "studio_sell_royalty_clawback",
    collectionId,
  });
}

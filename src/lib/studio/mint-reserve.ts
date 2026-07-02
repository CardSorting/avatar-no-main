/**
 * Studio mint reserve operations.
 * Re-exports the PostgreSQL transactional implementation from db/studio-mint-store.
 * The local (file-mode) fallbacks are kept here since they operate on the
 * in-memory store directly.
 */
import {
  getCreatorCollection,
  getCreatorShare,
  updateCreatorCollection,
  updateCreatorShare,
} from "./store";
import { mintPriceAt, creatorRoyaltyAmount, shareSellQuote } from "./bonding-curve";
import { dbEnabled } from "../db/pool";
import {
  reserveMintSlot as dbReserveMintSlot,
  rollbackMintReserve as dbRollbackMintReserve,
  reserveSellBackSlot as dbReserveSellBackSlot,
  rollbackSellBackReserve as dbRollbackSellBackReserve,
} from "../db/studio-mint-store";
import type { CreatorCollection, CreatorShare } from "./types";
import type { PoolClient } from "pg";

export type { PoolClient };
export type MintReserveResult =
  | {
      ok: true;
      collection: CreatorCollection;
      price: number;
      shareIndex: number;
      royalty: number;
    }
  | { ok: false; error: string };

export type SellReserveResult =
  | {
      ok: true;
      collection: CreatorCollection;
      share: CreatorShare;
      sellPrice: number;
      royalty: number;
    }
  | { ok: false; error: string };

/** Atomically reserves one mint slot (PostgreSQL tx in prod, in-memory otherwise). */
export async function reserveMintSlot(collectionId: string): Promise<MintReserveResult> {
  if (dbEnabled()) {
    const result = await dbReserveMintSlot(collectionId);
    if (result.ok) {
      updateCreatorCollection(collectionId, result.collection);
    }
    return result;
  }

  const local = getCreatorCollection(collectionId);
  if (!local) return { ok: false, error: "collection_not_found" };
  return reserveLocal(collectionId, local);
}

function reserveLocal(collectionId: string, c: CreatorCollection): MintReserveResult {
  if (c.status === "graduated" || c.sharesSold >= c.sharesCap) {
    return { ok: false, error: "sold_out" };
  }

  const price = mintPriceAt(c.sharesSold, c.sharesCap);
  if (!Number.isFinite(price)) return { ok: false, error: "sold_out" };

  const shareIndex = c.nextShareIndex;
  const royalty = creatorRoyaltyAmount(price);
  const updated = updateCreatorCollection(collectionId, {
    sharesSold: c.sharesSold + 1,
    nextShareIndex: shareIndex + 1,
    marketCapCredits: c.marketCapCredits + price,
    creatorEarningsCredits: c.creatorEarningsCredits + royalty,
    version: (c.version ?? 0) + 1,
  });
  if (!updated) return { ok: false, error: "collection_update_failed" };
  return { ok: true, collection: updated, price, shareIndex, royalty };
}

/** Rolls back a reserved mint slot after credit spend or batch failure. */
export async function rollbackMintReserve(
  collectionId: string,
  price: number,
  royalty: number,
): Promise<void> {
  if (dbEnabled()) {
    await dbRollbackMintReserve(collectionId, price, royalty);
    return;
  }

  const local = getCreatorCollection(collectionId);
  if (!local) return;
  updateCreatorCollection(collectionId, {
    sharesSold: Math.max(0, local.sharesSold - 1),
    nextShareIndex: local.nextShareIndex - 1,
    marketCapCredits: Math.max(0, local.marketCapCredits - price),
    creatorEarningsCredits: Math.max(0, local.creatorEarningsCredits - royalty),
    version: (local.version ?? 0) + 1,
  });
}

/** Atomically marks a share sold back and decrements collection supply. */
export async function reserveSellBackSlot(
  shareId: string,
  ownerUid: string,
  requestId: string,
): Promise<SellReserveResult> {
  if (dbEnabled()) {
    const result = await dbReserveSellBackSlot(shareId, ownerUid, requestId);
    if (result.ok) {
      updateCreatorShare(shareId, result.share);
      updateCreatorCollection(result.collection.id, result.collection);
    }
    return result;
  }

  const localShare = getCreatorShare(shareId);
  if (!localShare) return { ok: false, error: "share_not_found" };
  if (localShare.ownerId !== ownerUid) return { ok: false, error: "share_not_found" };
  if (localShare.soldBack || localShare.status !== "collected") {
    return { ok: false, error: "already_sold_back" };
  }

  return reserveSellLocal(shareId, requestId, localShare);
}

function reserveSellLocal(
  shareId: string,
  requestId: string,
  share: CreatorShare,
): SellReserveResult {
  const collection = getCreatorCollection(share.collectionId);
  if (!collection) return { ok: false, error: "collection_not_found" };

  const sellPrice = shareSellQuote(share.mintPrice);
  if (sellPrice <= 0) return { ok: false, error: "cannot_sell" };

  const royalty = creatorRoyaltyAmount(share.mintPrice);
  const now = new Date().toISOString();
  const updatedShare = updateCreatorShare(shareId, {
    soldBack: true,
    soldBackAt: now,
    soldBackPrice: sellPrice,
    sellRequestId: requestId,
  });
  if (!updatedShare) return { ok: false, error: "share_update_failed" };

  const updatedColl = updateCreatorCollection(collection.id, {
    sharesSold: Math.max(0, collection.sharesSold - 1),
    marketCapCredits: Math.max(0, collection.marketCapCredits - share.mintPrice),
    creatorEarningsCredits: Math.max(0, collection.creatorEarningsCredits - royalty),
    version: (collection.version ?? 0) + 1,
  });
  if (!updatedColl) return { ok: false, error: "collection_update_failed" };

  return { ok: true, collection: updatedColl, share: updatedShare, sellPrice, royalty };
}

/** Rolls back a sell-back reservation when credit payout fails. */
export async function rollbackSellBackReserve(
  shareId: string,
  mintPrice: number,
  royalty: number,
): Promise<void> {
  if (dbEnabled()) {
    await dbRollbackSellBackReserve(shareId, mintPrice, royalty);
    return;
  }

  const share = getCreatorShare(shareId);
  if (!share) return;
  const collection = getCreatorCollection(share.collectionId);
  if (!collection) return;
  updateCreatorShare(shareId, {
    soldBack: false,
    soldBackAt: null,
    soldBackPrice: null,
    sellRequestId: null,
  });
  updateCreatorCollection(collection.id, {
    sharesSold: collection.sharesSold + 1,
    marketCapCredits: collection.marketCapCredits + mintPrice,
    creatorEarningsCredits: collection.creatorEarningsCredits + royalty,
    version: (collection.version ?? 0) + 1,
  });
}

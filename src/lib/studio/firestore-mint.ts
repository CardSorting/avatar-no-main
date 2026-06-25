import { firestoreEnabled, getDb } from "../firestore/admin";
import { mintPriceAt, creatorRoyaltyAmount, shareSellQuote } from "./bonding-curve";
import {
  getCreatorCollection,
  getCreatorShare,
  updateCreatorCollection,
  updateCreatorShare,
} from "./store";
import type { CreatorCollection, CreatorShare } from "./types";

export type MintReserveResult =
  | {
      ok: true;
      collection: CreatorCollection;
      price: number;
      shareIndex: number;
      royalty: number;
    }
  | { ok: false; error: string };

function parseCollection(data: Record<string, unknown>): CreatorCollection | null {
  const payload = data.payload;
  if (typeof payload !== "string") return null;
  try {
    return JSON.parse(payload) as CreatorCollection;
  } catch {
    return null;
  }
}

function parseShare(data: Record<string, unknown> | undefined): CreatorShare | null {
  if (!data) return null;
  const payload = data.payload;
  if (typeof payload !== "string") return null;
  try {
    return JSON.parse(payload) as CreatorShare;
  } catch {
    return null;
  }
}

export type SellReserveResult =
  | {
      ok: true;
      collection: CreatorCollection;
      share: CreatorShare;
      sellPrice: number;
      royalty: number;
    }
  | { ok: false; error: string };

/** Atomically marks a share sold back and decrements collection supply. */
export async function reserveSellBackSlot(
  shareId: string,
  ownerUid: string,
  requestId: string,
): Promise<SellReserveResult> {
  const localShare = getCreatorShare(shareId);
  if (!localShare) return { ok: false, error: "share_not_found" };
  if (localShare.ownerId !== ownerUid) return { ok: false, error: "share_not_found" };
  if (localShare.soldBack || localShare.status !== "collected") {
    return { ok: false, error: "already_sold_back" };
  }

  if (!firestoreEnabled()) {
    return reserveSellLocal(shareId, ownerUid, requestId, localShare);
  }

  const db = await getDb();
  const shareRef = db.collection("studio_shares").doc(shareId);
  const collRef = db.collection("studio_collections").doc(localShare.collectionId);

  try {
    const result = await db.runTransaction(async (tx) => {
      const shareSnap = await tx.get(shareRef);
      if (!shareSnap.exists) return { ok: false as const, error: "share_not_found" };

      const share = parseShare(shareSnap.data() as Record<string, unknown>);
      if (!share || share.ownerId !== ownerUid) return { ok: false as const, error: "share_not_found" };
      if (share.soldBack || share.status !== "collected") {
        return { ok: false as const, error: "already_sold_back" };
      }

      const collSnap = await tx.get(collRef);
      if (!collSnap.exists) return { ok: false as const, error: "collection_not_found" };

      const c = parseCollection(collSnap.data() as Record<string, unknown>);
      if (!c) return { ok: false as const, error: "collection_not_found" };

      const sellPrice = shareSellQuote(share.mintPrice);
      if (sellPrice <= 0) return { ok: false as const, error: "cannot_sell" };

      const royalty = creatorRoyaltyAmount(share.mintPrice);
      const now = new Date().toISOString();
      const updatedShare: CreatorShare = {
        ...share,
        soldBack: true,
        soldBackAt: now,
        soldBackPrice: sellPrice,
        sellRequestId: requestId,
      };
      const updatedColl: CreatorCollection = {
        ...c,
        sharesSold: Math.max(0, c.sharesSold - 1),
        marketCapCredits: Math.max(0, c.marketCapCredits - share.mintPrice),
        creatorEarningsCredits: Math.max(0, c.creatorEarningsCredits - royalty),
        version: (c.version ?? 0) + 1,
        updatedAt: now,
      };

      tx.set(shareRef, {
        payload: JSON.stringify(updatedShare),
        collectionId: updatedShare.collectionId,
        ownerId: updatedShare.ownerId,
        requestId: updatedShare.requestId,
        soldBack: true,
        updatedAt: now,
      });
      tx.set(collRef, {
        payload: JSON.stringify(updatedColl),
        creatorId: updatedColl.creatorId,
        sharesSold: updatedColl.sharesSold,
        status: updatedColl.status,
        version: updatedColl.version,
        updatedAt: updatedColl.updatedAt,
      });

      return { ok: true as const, collection: updatedColl, share: updatedShare, sellPrice, royalty };
    });

    if (result.ok) {
      updateCreatorShare(shareId, result.share);
      updateCreatorCollection(result.collection.id, result.collection);
    }
    return result;
  } catch (err) {
    console.error("[studio] sell reserve transaction failed:", err);
    return { ok: false, error: "concurrent_sell" };
  }
}

function reserveSellLocal(
  shareId: string,
  _ownerUid: string,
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
  const share = getCreatorShare(shareId);
  if (!share) return;

  if (!firestoreEnabled()) {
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
    return;
  }

  const db = await getDb();
  const shareRef = db.collection("studio_shares").doc(shareId);
  const collRef = db.collection("studio_collections").doc(share.collectionId);

  try {
    let patchedShare: CreatorShare | undefined;
    let patchedColl: CreatorCollection | undefined;
    await db.runTransaction(async (tx) => {
      const shareSnap = await tx.get(shareRef);
      const collSnap = await tx.get(collRef);
      if (!shareSnap.exists || !collSnap.exists) return;

      const s = parseShare(shareSnap.data() as Record<string, unknown>);
      const c = parseCollection(collSnap.data() as Record<string, unknown>);
      if (!s || !c) return;

      const now = new Date().toISOString();
      patchedShare = {
        ...s,
        soldBack: false,
        soldBackAt: null,
        soldBackPrice: null,
        sellRequestId: null,
      };
      patchedColl = {
        ...c,
        sharesSold: c.sharesSold + 1,
        marketCapCredits: c.marketCapCredits + mintPrice,
        creatorEarningsCredits: c.creatorEarningsCredits + royalty,
        version: (c.version ?? 0) + 1,
        updatedAt: now,
      };

      tx.set(shareRef, {
        payload: JSON.stringify(patchedShare),
        collectionId: patchedShare.collectionId,
        ownerId: patchedShare.ownerId,
        requestId: patchedShare.requestId,
        soldBack: false,
        updatedAt: now,
      });
      tx.set(collRef, {
        payload: JSON.stringify(patchedColl),
        creatorId: patchedColl.creatorId,
        sharesSold: patchedColl.sharesSold,
        status: patchedColl.status,
        version: patchedColl.version,
        updatedAt: patchedColl.updatedAt,
      });
    });
    if (patchedShare) updateCreatorShare(shareId, patchedShare);
    if (patchedColl) updateCreatorCollection(patchedColl.id, patchedColl);
  } catch (err) {
    console.error("[studio] sell rollback transaction failed:", err);
  }
}

/** Atomically reserves one mint slot (Firestore transaction in prod, in-memory otherwise). */
export async function reserveMintSlot(collectionId: string): Promise<MintReserveResult> {
  const local = getCreatorCollection(collectionId);
  if (!local) return { ok: false, error: "collection_not_found" };

  if (!firestoreEnabled()) {
    return reserveLocal(collectionId, local);
  }

  const db = await getDb();
  const ref = db.collection("studio_collections").doc(collectionId);

  try {
    const result = await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists) return { ok: false as const, error: "collection_not_found" };

      const c = parseCollection(snap.data() as Record<string, unknown>);
      if (!c) return { ok: false as const, error: "collection_not_found" };

      if (c.status === "graduated" || c.sharesSold >= c.sharesCap) {
        return { ok: false as const, error: "sold_out" };
      }

      const price = mintPriceAt(c.sharesSold, c.sharesCap);
      if (!Number.isFinite(price)) return { ok: false as const, error: "sold_out" };

      const shareIndex = c.nextShareIndex;
      const royalty = creatorRoyaltyAmount(price);
      const updated: CreatorCollection = {
        ...c,
        sharesSold: c.sharesSold + 1,
        nextShareIndex: shareIndex + 1,
        marketCapCredits: c.marketCapCredits + price,
        creatorEarningsCredits: c.creatorEarningsCredits + royalty,
        version: (c.version ?? 0) + 1,
        updatedAt: new Date().toISOString(),
      };

      tx.set(ref, {
        payload: JSON.stringify(updated),
        creatorId: updated.creatorId,
        sharesSold: updated.sharesSold,
        status: updated.status,
        version: updated.version,
        updatedAt: updated.updatedAt,
      });

      return { ok: true as const, collection: updated, price, shareIndex, royalty };
    });

    if (result.ok) {
      updateCreatorCollection(collectionId, result.collection);
    }
    return result;
  } catch (err) {
    console.error("[studio] mint reserve transaction failed:", err);
    return { ok: false, error: "concurrent_mint" };
  }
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
  const local = getCreatorCollection(collectionId);
  if (!local) return;

  if (!firestoreEnabled()) {
    updateCreatorCollection(collectionId, {
      sharesSold: Math.max(0, local.sharesSold - 1),
      nextShareIndex: local.nextShareIndex - 1,
      marketCapCredits: Math.max(0, local.marketCapCredits - price),
      creatorEarningsCredits: Math.max(0, local.creatorEarningsCredits - royalty),
      version: (local.version ?? 0) + 1,
    });
    return;
  }

  const db = await getDb();
  const ref = db.collection("studio_collections").doc(collectionId);

  try {
    let patched: CreatorCollection | undefined;
    await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists) return;

      const c = parseCollection(snap.data() as Record<string, unknown>);
      if (!c) return;

      patched = {
        ...c,
        sharesSold: Math.max(0, c.sharesSold - 1),
        nextShareIndex: Math.max(1, c.nextShareIndex - 1),
        marketCapCredits: Math.max(0, c.marketCapCredits - price),
        creatorEarningsCredits: Math.max(0, c.creatorEarningsCredits - royalty),
        version: (c.version ?? 0) + 1,
        updatedAt: new Date().toISOString(),
      };

      tx.set(ref, {
        payload: JSON.stringify(patched),
        creatorId: patched.creatorId,
        sharesSold: patched.sharesSold,
        status: patched.status,
        version: patched.version,
        updatedAt: patched.updatedAt,
      });
    });
    if (patched) updateCreatorCollection(collectionId, patched);
  } catch (err) {
    console.error("[studio] mint rollback transaction failed:", err);
  }
}

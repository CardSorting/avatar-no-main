import { dbEnabled, withTx } from "./pool";
import { ensureTableInTx } from "./doc-store";
import type { PoolClient } from "pg";
import type { CreatorCollection, CreatorShare } from "../studio/types";
import { mintPriceAt, creatorRoyaltyAmount, shareSellQuote } from "../studio/bonding-curve";

/**
 * PostgreSQL transactional mint/sell-back reserve operations.
 * Replaces the Firestore transaction logic in studio/firestore-mint.ts.
 * Uses SELECT ... FOR UPDATE for row-level locking within a serializable tx.
 */

function parseCollection(row: Record<string, unknown> | undefined): CreatorCollection | null {
  if (!row) return null;
  const payload = row.payload;
  if (typeof payload !== "string") return null;
  try {
    return JSON.parse(payload) as CreatorCollection;
  } catch {
    return null;
  }
}

function parseShare(row: Record<string, unknown> | undefined): CreatorShare | null {
  if (!row) return null;
  const payload = row.payload;
  if (typeof payload !== "string") return null;
  try {
    return JSON.parse(payload) as CreatorShare;
  } catch {
    return null;
  }
}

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

const COLL_TABLE = "studio_collections";
const SHARE_TABLE = "studio_shares";

/** Atomically reserves one mint slot (PostgreSQL transaction in prod, in-memory otherwise). */
export async function reserveMintSlot(collectionId: string): Promise<MintReserveResult> {
  if (!dbEnabled()) return { ok: false, error: "db_not_enabled" };

  try {
    return await withTx(async (client) => {
      await ensureTableInTx(client, COLL_TABLE);
      await ensureTableInTx(client, SHARE_TABLE);

      const res = await client.query(`SELECT payload FROM "${COLL_TABLE}" WHERE id = $1 FOR UPDATE`, [
        collectionId,
      ]);
      if (res.rows.length === 0) return { ok: false as const, error: "collection_not_found" };

      const c = parseCollection(res.rows[0]);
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

      await client.query(
        `INSERT INTO "${COLL_TABLE}" (id, payload, indexed, updated_at)
         VALUES ($1, $2, $3, now())
         ON CONFLICT (id) DO UPDATE SET payload = $2, indexed = $3, updated_at = now()`,
        [
          collectionId,
          JSON.stringify(updated),
          JSON.stringify({
            creatorId: updated.creatorId,
            sharesSold: updated.sharesSold,
            status: updated.status,
            version: updated.version,
          }),
        ],
      );

      return { ok: true as const, collection: updated, price, shareIndex, royalty };
    });
  } catch (err) {
    console.error("[studio] mint reserve transaction failed:", err);
    return { ok: false, error: "concurrent_mint" };
  }
}

/** Rolls back a reserved mint slot after credit spend or batch failure. */
export async function rollbackMintReserve(
  collectionId: string,
  price: number,
  royalty: number,
): Promise<void> {
  if (!dbEnabled()) return;

  try {
    await withTx(async (client) => {
      await ensureTableInTx(client, COLL_TABLE);

      const res = await client.query(`SELECT payload FROM "${COLL_TABLE}" WHERE id = $1 FOR UPDATE`, [
        collectionId,
      ]);
      if (res.rows.length === 0) return;

      const c = parseCollection(res.rows[0]);
      if (!c) return;

      const patched: CreatorCollection = {
        ...c,
        sharesSold: Math.max(0, c.sharesSold - 1),
        nextShareIndex: Math.max(1, c.nextShareIndex - 1),
        marketCapCredits: Math.max(0, c.marketCapCredits - price),
        creatorEarningsCredits: Math.max(0, c.creatorEarningsCredits - royalty),
        version: (c.version ?? 0) + 1,
        updatedAt: new Date().toISOString(),
      };

      await client.query(
        `UPDATE "${COLL_TABLE}" SET payload = $1, updated_at = now() WHERE id = $2`,
        [JSON.stringify(patched), collectionId],
      );
    });
  } catch (err) {
    console.error("[studio] mint rollback transaction failed:", err);
  }
}

/** Atomically marks a share sold back and decrements collection supply. */
export async function reserveSellBackSlot(
  shareId: string,
  ownerUid: string,
  requestId: string,
): Promise<SellReserveResult> {
  if (!dbEnabled()) return { ok: false, error: "db_not_enabled" };

  try {
    return await withTx(async (client) => {
      await ensureTableInTx(client, COLL_TABLE);
      await ensureTableInTx(client, SHARE_TABLE);

      const shareRes = await client.query(`SELECT payload FROM "${SHARE_TABLE}" WHERE id = $1 FOR UPDATE`, [
        shareId,
      ]);
      if (shareRes.rows.length === 0) return { ok: false as const, error: "share_not_found" };

      const share = parseShare(shareRes.rows[0]);
      if (!share || share.ownerId !== ownerUid) return { ok: false as const, error: "share_not_found" };
      if (share.soldBack || share.status !== "collected") {
        return { ok: false as const, error: "already_sold_back" };
      }

      const collRes = await client.query(`SELECT payload FROM "${COLL_TABLE}" WHERE id = $1 FOR UPDATE`, [
        share.collectionId,
      ]);
      if (collRes.rows.length === 0) return { ok: false as const, error: "collection_not_found" };

      const c = parseCollection(collRes.rows[0]);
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

      await client.query(
        `UPDATE "${SHARE_TABLE}" SET payload = $1, updated_at = now() WHERE id = $2`,
        [JSON.stringify(updatedShare), shareId],
      );
      await client.query(
        `UPDATE "${COLL_TABLE}" SET payload = $1, updated_at = now() WHERE id = $2`,
        [JSON.stringify(updatedColl), c.id],
      );

      return { ok: true as const, collection: updatedColl, share: updatedShare, sellPrice, royalty };
    });
  } catch (err) {
    console.error("[studio] sell reserve transaction failed:", err);
    return { ok: false, error: "concurrent_sell" };
  }
}

/** Rolls back a sell-back reservation when credit payout fails. */
export async function rollbackSellBackReserve(
  shareId: string,
  mintPrice: number,
  royalty: number,
): Promise<void> {
  if (!dbEnabled()) return;

  try {
    await withTx(async (client) => {
      await ensureTableInTx(client, COLL_TABLE);
      await ensureTableInTx(client, SHARE_TABLE);

      const shareRes = await client.query(`SELECT payload FROM "${SHARE_TABLE}" WHERE id = $1 FOR UPDATE`, [
        shareId,
      ]);
      if (shareRes.rows.length === 0) return;

      const s = parseShare(shareRes.rows[0]);
      if (!s) return;

      const collRes = await client.query(`SELECT payload FROM "${COLL_TABLE}" WHERE id = $1 FOR UPDATE`, [
        s.collectionId,
      ]);
      if (collRes.rows.length === 0) return;

      const c = parseCollection(collRes.rows[0]);
      if (!c) return;

      const now = new Date().toISOString();
      const patchedShare: CreatorShare = {
        ...s,
        soldBack: false,
        soldBackAt: null,
        soldBackPrice: null,
        sellRequestId: null,
      };
      const patchedColl: CreatorCollection = {
        ...c,
        sharesSold: c.sharesSold + 1,
        marketCapCredits: c.marketCapCredits + mintPrice,
        creatorEarningsCredits: c.creatorEarningsCredits + royalty,
        version: (c.version ?? 0) + 1,
        updatedAt: now,
      };

      await client.query(`UPDATE "${SHARE_TABLE}" SET payload = $1, updated_at = now() WHERE id = $2`, [
        JSON.stringify(patchedShare),
        shareId,
      ]);
      await client.query(`UPDATE "${COLL_TABLE}" SET payload = $1, updated_at = now() WHERE id = $2`, [
        JSON.stringify(patchedColl),
        c.id,
      ]);
    });
  } catch (err) {
    console.error("[studio] sell rollback transaction failed:", err);
  }
}

export type { PoolClient };

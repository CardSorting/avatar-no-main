import fs from "node:fs";
import path from "node:path";
import { GACHA_DATA_DIR } from "../config";
import type { Auction, AuctionStatus } from "./auction";

/**
 * Auction persistence.
 * Port of backend/lib/avatar_backend/marketplace/store/*.ex (the dev in-memory
 * + file stores). Keyed by auction id, indexed by character. File-backed at
 * marketplace.json — production should move to Firestore.
 */

let auctions: Map<string, Auction> | null = null;

function storePath(): string {
  return path.join(GACHA_DATA_DIR, "marketplace.json");
}

function ensure(): Map<string, Auction> {
  if (auctions) return auctions;
  auctions = new Map();
  const p = storePath();
  if (fs.existsSync(p)) {
    try {
      const json = JSON.parse(fs.readFileSync(p, "utf8")) as { auctions?: Auction[] };
      for (const a of json.auctions ?? []) auctions.set(a.id, a);
    } catch {
      /* ignore corrupt file */
    }
  }
  return auctions;
}

function persist(): void {
  if (process.env.STORE_BACKEND === "firestore") return; // per-doc write-through below
  try {
    const p = storePath();
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, JSON.stringify({ auctions: Array.from(ensure().values()) }, null, 2));
  } catch {
    /* best-effort */
  }
}

// ---- Firestore durability (marketplace_auctions collection) ----
const auctionPending: Promise<void>[] = [];
let marketHydrated = false;

function auctionStore() {
  return import("../firestore/doc-store").then((m) => m.docStore<Auction>("marketplace_auctions"));
}

function writeThroughAuction(a: Auction): void {
  if (process.env.STORE_BACKEND !== "firestore") return;
  auctionPending.push(
    (async () => {
      const store = await auctionStore();
      await store.put(a.id, a, {
        characterId: a.characterId,
        status: a.status,
        sellerUid: a.sellerUid,
        highestBidderUid: a.highestBidderUid,
        buyerUid: a.buyerUid,
        collectibleId: a.collectibleId,
      });
    })().catch((err) => console.error(`[marketplace] write-through failed for ${a.id}:`, err)),
  );
}

/** Awaits pending Firestore writes (call before responding to a mutation). */
export async function flushMarketplace(): Promise<void> {
  const inflight = auctionPending.splice(0, auctionPending.length);
  await Promise.allSettled(inflight);
}

/** Cold-start hydration from Firestore (no-op in file mode). */
export async function ensureMarketplaceHydrated(): Promise<void> {
  if (marketHydrated) return;
  if (process.env.STORE_BACKEND !== "firestore") {
    marketHydrated = true;
    return;
  }
  const store = await auctionStore();
  const rows = await store.loadAll();
  const m = new Map<string, Auction>();
  for (const a of rows) m.set(a.id, a);
  auctions = m;
  marketHydrated = true;
}

export function createAuction(auction: Auction): void {
  ensure().set(auction.id, auction);
  persist();
  writeThroughAuction(auction);
}

export function getAuction(characterId: string, auctionId: string): Auction | undefined {
  const a = ensure().get(auctionId);
  return a && a.characterId === characterId ? a : undefined;
}

export function getAuctionById(auctionId: string): Auction | undefined {
  return ensure().get(auctionId);
}

export function updateAuction(
  characterId: string,
  auctionId: string,
  patch: Partial<Auction>,
): Auction | undefined {
  const a = getAuction(characterId, auctionId);
  if (!a) return undefined;
  Object.assign(a, patch, { updatedAt: new Date().toISOString() });
  persist();
  writeThroughAuction(a);
  return a;
}

export interface ListOpts {
  status?: AuctionStatus;
  sellerUid?: string;
  bidderUid?: string;
  buyerUid?: string;
}

function matches(a: Auction, opts: ListOpts): boolean {
  if (opts.status && a.status !== opts.status) return false;
  if (opts.sellerUid && a.sellerUid !== opts.sellerUid) return false;
  if (opts.bidderUid && a.highestBidderUid !== opts.bidderUid) return false;
  if (opts.buyerUid && a.buyerUid !== opts.buyerUid) return false;
  return true;
}

export function listAuctions(characterId: string, opts: ListOpts = {}): Auction[] {
  return Array.from(ensure().values()).filter((a) => a.characterId === characterId && matches(a, opts));
}

export function listAllAuctions(opts: ListOpts = {}): Auction[] {
  return Array.from(ensure().values()).filter((a) => matches(a, opts));
}

export function listCharacterHubIds(): string[] {
  const ids = new Set<string>();
  for (const a of ensure().values()) ids.add(a.characterId);
  return Array.from(ids);
}

export function findActiveAuctionByCollectible(collectibleId: string): Auction | undefined {
  return Array.from(ensure().values()).find(
    (a) => a.collectibleId === collectibleId && a.status === "active",
  );
}

export function listRecentSales(limit: number): Auction[] {
  return Array.from(ensure().values())
    .filter((a) => a.status === "sold")
    .sort((x, y) => (y.soldAt ?? "").localeCompare(x.soldAt ?? ""))
    .slice(0, limit);
}

export function reset(): void {
  try {
    fs.rmSync(storePath(), { force: true });
  } catch {
    /* ignore */
  }
  auctions = new Map();
}

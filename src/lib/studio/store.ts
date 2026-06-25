import fs from "node:fs";
import path from "node:path";
import { GACHA_DATA_DIR } from "../config";
import type { CollectionStatus, CreatorCollection, CreatorShare, StudioAvatar } from "./types";

/**
 * Studio persistence — user avatars, creator collections, and shares.
 * File-backed in dev; Firestore write-through in production.
 */

let avatars: Map<string, StudioAvatar> | null = null;
let collections: Map<string, CreatorCollection> | null = null;
let shares: Map<string, CreatorShare> | null = null;

/** Per-collection mutex for atomic mint/sell (single-writer per process). */
const collectionLocks = new Map<string, Promise<void>>();

function studioDir(): string {
  return path.join(GACHA_DATA_DIR, "studio");
}

function avatarsPath(): string {
  return path.join(studioDir(), "avatars.json");
}

function collectionsPath(): string {
  return path.join(studioDir(), "collections.json");
}

function sharesPath(): string {
  return path.join(studioDir(), "shares.json");
}

function loadMap<T extends { id: string }>(filePath: string): Map<string, T> {
  const m = new Map<string, T>();
  if (fs.existsSync(filePath)) {
    try {
      const json = JSON.parse(fs.readFileSync(filePath, "utf8")) as { items?: T[] };
      for (const item of json.items ?? []) m.set(item.id, item);
    } catch {
      /* ignore corrupt file */
    }
  }
  return m;
}

function persistMap<T>(filePath: string, map: Map<string, T>): void {
  if (process.env.STORE_BACKEND === "firestore") return;
  try {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, JSON.stringify({ items: Array.from(map.values()) }, null, 2));
  } catch {
    /* best-effort */
  }
}

function normalizeCollection(raw: CreatorCollection, collectionId?: string): CreatorCollection {
  const sharesSold = raw.sharesSold ?? 0;
  let nextShareIndex = raw.nextShareIndex;
  if (nextShareIndex == null && collectionId) {
    nextShareIndex = maxShareIndexForCollection(collectionId) + 1;
  }
  if (nextShareIndex == null) nextShareIndex = Math.max(sharesSold, 0) + 1;

  return {
    ...raw,
    status: raw.status ?? (sharesSold >= raw.sharesCap ? "graduated" : "active"),
    creatorEarningsCredits: raw.creatorEarningsCredits ?? 0,
    graduatedAt: raw.graduatedAt ?? null,
    nextShareIndex,
    version: raw.version ?? 0,
  };
}

function normalizeShare(raw: CreatorShare): CreatorShare {
  return {
    ...raw,
    status: raw.status ?? (raw.variantImageUrl ? "collected" : raw.soldBack ? "failed" : "collected"),
    batchId: raw.batchId ?? null,
    requestId: raw.requestId ?? null,
    sellRequestId: raw.sellRequestId ?? null,
    soldBack: raw.soldBack ?? false,
    soldBackAt: raw.soldBackAt ?? null,
    soldBackPrice: raw.soldBackPrice ?? null,
  };
}

function maxShareIndexForCollection(collectionId: string): number {
  return listSharesByCollectionRaw(collectionId).reduce((m, s) => Math.max(m, s.shareIndex), 0);
}

function listSharesByCollectionRaw(collectionId: string): CreatorShare[] {
  return Array.from(ensureShares().values()).filter((s) => s.collectionId === collectionId);
}

function ensureAvatars(): Map<string, StudioAvatar> {
  if (!avatars) avatars = loadMap<StudioAvatar>(avatarsPath());
  return avatars;
}

function ensureCollections(): Map<string, CreatorCollection> {
  if (!collections) {
    collections = loadMap<CreatorCollection>(collectionsPath());
    for (const [id, c] of collections) {
      collections.set(id, normalizeCollection(c, id));
    }
  }
  return collections;
}

function ensureShares(): Map<string, CreatorShare> {
  if (!shares) {
    shares = loadMap<CreatorShare>(sharesPath());
    for (const [id, s] of shares) {
      shares.set(id, normalizeShare(s));
    }
  }
  return shares;
}

// ---- Firestore durability ----
const studioPending: Promise<void>[] = [];
let studioHydrated = false;

function studioStore<T>(collection: string) {
  return import("../firestore/doc-store").then((m) => m.docStore<T>(`studio_${collection}`));
}

function writeThrough<T extends { id: string }>(
  collection: string,
  item: T,
  fields: Record<string, unknown>,
): void {
  if (process.env.STORE_BACKEND !== "firestore") return;
  studioPending.push(
    (async () => {
      const store = await studioStore<T>(collection);
      await store.put(item.id, item, fields);
    })().catch((err) => console.error(`[studio] write-through failed for ${item.id}:`, err)),
  );
}

export async function flushStudio(): Promise<void> {
  const inflight = studioPending.splice(0, studioPending.length);
  await Promise.allSettled(inflight);
}

export async function ensureStudioHydrated(): Promise<void> {
  if (studioHydrated) return;
  if (process.env.STORE_BACKEND !== "firestore") {
    studioHydrated = true;
    return;
  }
  const [avatarStore, collectionStore, shareStore] = await Promise.all([
    studioStore<StudioAvatar>("avatars"),
    studioStore<CreatorCollection>("collections"),
    studioStore<CreatorShare>("shares"),
  ]);
  const [avatarRows, collectionRows, shareRows] = await Promise.all([
    avatarStore.loadAll(),
    collectionStore.loadAll(),
    shareStore.loadAll(),
  ]);
  avatars = new Map(avatarRows.map((a) => [a.id, a]));
  collections = new Map(collectionRows.map((c) => [c.id, normalizeCollection(c, c.id)]));
  shares = new Map(shareRows.map((s) => [s.id, normalizeShare(s)]));
  studioHydrated = true;
}

/** Serializes mutations per collection to prevent oversell races. */
export async function withCollectionLock<T>(
  collectionId: string,
  fn: () => T | Promise<T>,
): Promise<T> {
  const prev = collectionLocks.get(collectionId) ?? Promise.resolve();
  let release!: () => void;
  const gate = new Promise<void>((r) => {
    release = r;
  });
  collectionLocks.set(collectionId, prev.then(() => gate));
  await prev;
  try {
    return await fn();
  } finally {
    release();
  }
}

// ---- Avatars ----

export function createStudioAvatar(avatar: StudioAvatar): void {
  ensureAvatars().set(avatar.id, avatar);
  persistMap(avatarsPath(), ensureAvatars());
  writeThrough("avatars", avatar, { userId: avatar.userId, kind: avatar.kind });
}

export function getStudioAvatar(id: string): StudioAvatar | undefined {
  return ensureAvatars().get(id);
}

export function listStudioAvatarsByUser(userId: string): StudioAvatar[] {
  return Array.from(ensureAvatars().values())
    .filter((a) => a.userId === userId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

// ---- Collections ----

export function createCreatorCollection(collection: CreatorCollection): void {
  ensureCollections().set(collection.id, collection);
  persistMap(collectionsPath(), ensureCollections());
  writeThrough("collections", collection, {
    creatorId: collection.creatorId,
    sharesSold: collection.sharesSold,
    status: collection.status,
    version: collection.version ?? 0,
  });
}

export function getCreatorCollection(id: string): CreatorCollection | undefined {
  const c = ensureCollections().get(id);
  return c ? normalizeCollection(c, id) : undefined;
}

export function updateCreatorCollection(
  id: string,
  patch: Partial<CreatorCollection>,
): CreatorCollection | undefined {
  const c = ensureCollections().get(id);
  if (!c) return undefined;
  Object.assign(c, patch, { updatedAt: new Date().toISOString() });
  persistMap(collectionsPath(), ensureCollections());
  writeThrough("collections", c, {
    creatorId: c.creatorId,
    sharesSold: c.sharesSold,
    status: c.status,
    version: c.version ?? 0,
  });
  return c;
}

export type CollectionSort = "newest" | "marketCap" | "hot" | "ending";

export function listCreatorCollections(
  opts: {
    limit?: number;
    creatorId?: string;
    sort?: CollectionSort;
    tag?: string;
    query?: string;
    hotScoreFn?: (c: CreatorCollection) => number;
  } = {},
): CreatorCollection[] {
  let rows = Array.from(ensureCollections().values()).map((c) => normalizeCollection(c, c.id));

  if (opts.creatorId) rows = rows.filter((c) => c.creatorId === opts.creatorId);
  if (opts.tag) rows = rows.filter((c) => c.tags.includes(opts.tag!));
  if (opts.query) {
    const q = opts.query.toLowerCase();
    rows = rows.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        c.subtitle.toLowerCase().includes(q) ||
        c.creatorName.toLowerCase().includes(q),
    );
  }

  const sort = opts.sort ?? "newest";
  if (sort === "marketCap") {
    rows.sort((a, b) => b.marketCapCredits - a.marketCapCredits);
  } else if (sort === "hot" && opts.hotScoreFn) {
    rows.sort((a, b) => opts.hotScoreFn!(b) - opts.hotScoreFn!(a));
  } else if (sort === "ending") {
    rows.sort((a, b) => {
      const remA = a.sharesCap - a.sharesSold;
      const remB = b.sharesCap - b.sharesSold;
      if (remA !== remB) return remA - remB;
      return b.marketCapCredits - a.marketCapCredits;
    });
  } else {
    rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  if (opts.limit) rows = rows.slice(0, opts.limit);
  return rows;
}

// ---- Shares ----

export function createCreatorShare(share: CreatorShare): void {
  ensureShares().set(share.id, share);
  persistMap(sharesPath(), ensureShares());
  writeThrough("shares", share, {
    collectionId: share.collectionId,
    ownerId: share.ownerId,
    requestId: share.requestId,
  });
}

export function getCreatorShare(id: string): CreatorShare | undefined {
  const s = ensureShares().get(id);
  return s ? normalizeShare(s) : undefined;
}

export function getShareByRequestId(requestId: string): CreatorShare | undefined {
  return Array.from(ensureShares().values()).find((s) => s.requestId === requestId);
}

export function getShareBySellRequestId(requestId: string): CreatorShare | undefined {
  return Array.from(ensureShares().values()).find((s) => s.sellRequestId === requestId);
}

export function updateCreatorShare(
  id: string,
  patch: Partial<CreatorShare>,
): CreatorShare | undefined {
  const s = ensureShares().get(id);
  if (!s) return undefined;
  Object.assign(s, patch);
  persistMap(sharesPath(), ensureShares());
  writeThrough("shares", s, {
    collectionId: s.collectionId,
    ownerId: s.ownerId,
    requestId: s.requestId,
  });
  return s;
}

export function listSharesByCollection(collectionId: string): CreatorShare[] {
  return Array.from(ensureShares().values())
    .filter((s) => s.collectionId === collectionId)
    .sort((a, b) => a.shareIndex - b.shareIndex)
    .map(normalizeShare);
}

export function listSharesByOwner(ownerId: string): CreatorShare[] {
  return Array.from(ensureShares().values())
    .filter((s) => s.ownerId === ownerId && !s.soldBack)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map(normalizeShare);
}

/** Transfer studio share ownership on marketplace settlement. */
export function transferShareOwnership(
  shareId: string,
  fromUid: string,
  toUid: string,
): { ok: true } | { ok: false; error: string } {
  const share = getCreatorShare(shareId);
  if (!share) return { ok: false, error: "share_not_found" };
  if (share.ownerId !== fromUid) return { ok: false, error: "not_owner" };
  if (share.soldBack || share.status !== "collected") return { ok: false, error: "share_not_transferable" };
  updateCreatorShare(shareId, { ownerId: toUid });
  return { ok: true };
}

export function activeSharesSold(collectionId: string): number {
  return listSharesByCollection(collectionId).filter((s) => !s.soldBack).length;
}

export function reconcileCollectionStatus(collectionId: string): CreatorCollection | undefined {
  const c = getCreatorCollection(collectionId);
  if (!c) return undefined;
  const active = activeSharesSold(collectionId);
  const nextShareIndex = Math.max(c.nextShareIndex, maxShareIndexForCollection(collectionId) + 1);

  let status = c.status;
  let graduatedAt = c.graduatedAt;

  if (c.status === "graduated") {
    // One-way graduation: sold-backs do not reopen the pool.
    status = "graduated";
  } else if (active >= c.sharesCap) {
    status = "graduated";
    graduatedAt = graduatedAt ?? new Date().toISOString();
  } else {
    status = "active";
  }

  if (active !== c.sharesSold || nextShareIndex !== c.nextShareIndex || status !== c.status) {
    return updateCreatorCollection(collectionId, { sharesSold: active, nextShareIndex, status, graduatedAt });
  }
  return c;
}

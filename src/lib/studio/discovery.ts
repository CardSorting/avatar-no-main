import fs from "node:fs";
import path from "node:path";
import { GACHA_DATA_DIR } from "../config";
import { firestoreEnabled } from "../firestore/admin";
import type { CreatorCollection } from "./types";
import {
  listPublicCollectionsFromFirestore,
  syncPublicCollectionToFirestore,
} from "./public-collections-sync";

/**
 * Server-side discovery index mirroring Firestore public_collections shape.
 * Written on studio collection publish for cross-feed discovery.
 */

export interface PublicCollectionEntry {
  id: string;
  rootId: string;
  studioCollectionId: string;
  creatorId: string;
  creatorName: string;
  creatorAvatar: string | null;
  creatorTier: string;
  title: string;
  subtitle: string;
  coverImageUrl: string;
  members: string[];
  memberCount: number;
  variantCount: number;
  tags: string[];
  likesCount: number;
  likedBy: string[];
  marketCapCredits: number;
  sharesSold: number;
  sharesCap: number;
  createdAt: string;
  updatedAt: string;
}

let entries: Map<string, PublicCollectionEntry> | null = null;

function filePath(): string {
  return path.join(GACHA_DATA_DIR, "studio", "public_collections.json");
}

function ensure(): Map<string, PublicCollectionEntry> {
  if (entries) return entries;
  entries = new Map();
  const p = filePath();
  if (fs.existsSync(p)) {
    try {
      const json = JSON.parse(fs.readFileSync(p, "utf8")) as { items?: PublicCollectionEntry[] };
      for (const item of json.items ?? []) entries.set(item.id, item);
    } catch {
      /* ignore */
    }
  }
  return entries;
}

function persist(): void {
  if (process.env.STORE_BACKEND === "firestore") return;
  try {
    const p = filePath();
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, JSON.stringify({ items: Array.from(ensure().values()) }, null, 2));
  } catch {
    /* best-effort */
  }
}

export function publishToDiscovery(collection: CreatorCollection): PublicCollectionEntry {
  const now = new Date().toISOString();
  const entry: PublicCollectionEntry = {
    id: `pub_${collection.id}`,
    rootId: `pub_${collection.id}`,
    studioCollectionId: collection.id,
    creatorId: collection.creatorId,
    creatorName: collection.creatorName,
    creatorAvatar: collection.creatorAvatar,
    creatorTier: "Creator",
    title: collection.title,
    subtitle: collection.subtitle,
    coverImageUrl: collection.coverImageUrl,
    members: [collection.coverImageUrl],
    memberCount: 1,
    variantCount: Math.max(1, collection.mintedVariants.length),
    tags: collection.tags,
    likesCount: collection.likesCount,
    likedBy: [],
    marketCapCredits: collection.marketCapCredits,
    sharesSold: collection.sharesSold,
    sharesCap: collection.sharesCap,
    createdAt: collection.createdAt,
    updatedAt: now,
  };
  ensure().set(entry.id, entry);
  persist();
  void syncPublicCollectionToFirestore(entry);
  return entry;
}

export function syncDiscoveryStats(collection: CreatorCollection): void {
  const key = `pub_${collection.id}`;
  const existing = ensure().get(key);
  if (!existing) return;
  Object.assign(existing, {
    marketCapCredits: collection.marketCapCredits,
    sharesSold: collection.sharesSold,
    variantCount: Math.max(existing.variantCount, collection.mintedVariants.length),
    likesCount: collection.likesCount,
    updatedAt: new Date().toISOString(),
  });
  persist();
  void syncPublicCollectionToFirestore(existing);
}

export function listDiscovery(opts: { limit?: number; creatorId?: string } = {}): PublicCollectionEntry[] {
  let rows = Array.from(ensure().values());
  if (opts.creatorId) rows = rows.filter((r) => r.creatorId === opts.creatorId);
  rows.sort((a, b) => b.marketCapCredits - a.marketCapCredits || b.createdAt.localeCompare(a.createdAt));
  if (opts.limit) rows = rows.slice(0, opts.limit);
  return rows;
}

/** Firestore-backed discover list (production); falls back to file index. */
export async function listDiscoveryAsync(
  opts: { limit?: number; creatorId?: string } = {},
): Promise<PublicCollectionEntry[]> {
  if (firestoreEnabled()) {
    const rows = await listPublicCollectionsFromFirestore(opts);
    if (rows.length > 0) return rows;
  }
  return listDiscovery(opts);
}

export function getDiscoveryByStudioId(studioCollectionId: string): PublicCollectionEntry | undefined {
  return ensure().get(`pub_${studioCollectionId}`);
}

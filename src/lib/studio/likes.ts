import fs from "node:fs";
import path from "node:path";
import { GACHA_DATA_DIR } from "../config";
import { broadcast, topics } from "../events/bus";
import { getCreatorCollection, updateCreatorCollection } from "./store";
import { syncDiscoveryStats } from "./discovery";
import { syncPublicCollectionLikes } from "./public-collections-sync";

/**
 * Per-collection like tracking (collectionId -> Set of uids).
 * File-backed in dev; Firestore write-through in production.
 */

let likes: Map<string, Set<string>> | null = null;
const likesPending: Promise<void>[] = [];
let likesHydrated = false;

function likesPath(): string {
  return path.join(GACHA_DATA_DIR, "studio", "likes.json");
}

function ensureLikes(): Map<string, Set<string>> {
  if (!likes) {
    likes = new Map();
    const p = likesPath();
    if (fs.existsSync(p)) {
      try {
        const json = JSON.parse(fs.readFileSync(p, "utf8")) as {
          items?: Array<{ collectionId: string; uids: string[] }>;
        };
        for (const row of json.items ?? []) {
          likes.set(row.collectionId, new Set(row.uids));
        }
      } catch {
        /* ignore */
      }
    }
  }
  return likes;
}

function persistLikes(): void {
  if (process.env.STORE_BACKEND === "firestore") return;
  try {
    const p = likesPath();
    fs.mkdirSync(path.dirname(p), { recursive: true });
    const items = Array.from(ensureLikes().entries()).map(([collectionId, uids]) => ({
      collectionId,
      uids: Array.from(uids),
    }));
    fs.writeFileSync(p, JSON.stringify({ items }, null, 2));
  } catch {
    /* best-effort */
  }
}

function likesStore() {
  return import("../firestore/doc-store").then((m) =>
    m.docStore<{ collectionId: string; uids: string[] }>("studio_likes"),
  );
}

function writeThroughLike(collectionId: string, uids: string[]): void {
  if (process.env.STORE_BACKEND !== "firestore") return;
  likesPending.push(
    (async () => {
      const store = await likesStore();
      await store.put(collectionId, { collectionId, uids }, { collectionId, count: uids.length });
    })().catch((e) => console.error(`[studio] likes write-through failed for ${collectionId}:`, e)),
  );
}

export async function flushStudioLikes(): Promise<void> {
  const inflight = likesPending.splice(0, likesPending.length);
  await Promise.allSettled(inflight);
}

export async function ensureStudioLikesHydrated(): Promise<void> {
  if (likesHydrated) return;
  if (process.env.STORE_BACKEND !== "firestore") {
    likesHydrated = true;
    return;
  }
  const store = await likesStore();
  const rows = await store.loadAll();
  likes = new Map(rows.map((r) => [r.collectionId, new Set(r.uids)]));
  likesHydrated = true;
}

export function likesCount(collectionId: string): number {
  return ensureLikes().get(collectionId)?.size ?? 0;
}

export function userLikedCollection(uid: string, collectionId: string): boolean {
  return ensureLikes().get(collectionId)?.has(uid) ?? false;
}

export function toggleCollectionLike(
  uid: string,
  collectionId: string,
): { ok: true; liked: boolean; likesCount: number } | { ok: false; error: string } {
  const collection = getCreatorCollection(collectionId);
  if (!collection) return { ok: false, error: "collection_not_found" };

  const map = ensureLikes();
  let set = map.get(collectionId);
  if (!set) {
    set = new Set();
    map.set(collectionId, set);
  }

  let liked: boolean;
  if (set.has(uid)) {
    set.delete(uid);
    liked = false;
  } else {
    set.add(uid);
    liked = true;
  }

  const count = set.size;
  persistLikes();
  writeThroughLike(collectionId, Array.from(set));

  const updated = updateCreatorCollection(collectionId, { likesCount: count });
  if (updated) syncDiscoveryStats({ ...updated, likesCount: count });
  void syncPublicCollectionLikes(collectionId, count);
  broadcast(topics.studioBrowse(), "collection_liked", { collectionId, likesCount: count, liked });

  return { ok: true, liked, likesCount: count };
}

import { firestoreEnabled, getDb } from "../firestore/admin";
import type { PublicCollectionEntry } from "./discovery";

/**
 * Syncs studio discovery entries to Firestore `public_collections` (admin SDK).
 * Enables cross-app discover feeds and client-readable public collection docs.
 */

function membersForEntry(entry: PublicCollectionEntry): string[] {
  const base = entry.members.length > 0 ? [...entry.members] : [entry.coverImageUrl];
  while (base.length < 2) base.push(entry.coverImageUrl);
  return base.slice(0, 24);
}

function toFirestoreDoc(entry: PublicCollectionEntry, updatedAtMs: number) {
  const members = membersForEntry(entry);
  const createdAtMs = Number.isFinite(Date.parse(entry.createdAt))
    ? new Date(entry.createdAt).getTime()
    : updatedAtMs;

  return {
    id: entry.id,
    rootId: entry.rootId,
    studioCollectionId: entry.studioCollectionId,
    creatorId: entry.creatorId,
    creatorName: entry.creatorName,
    creatorAvatar: entry.creatorAvatar ?? "",
    creatorTier: entry.creatorTier,
    title: entry.title,
    subtitle: entry.subtitle,
    coverImageUrl: entry.coverImageUrl,
    members,
    memberCount: members.length,
    variantCount: Math.max(1, entry.variantCount),
    tags: entry.tags,
    likesCount: entry.likesCount,
    likedBy: entry.likedBy,
    marketCapCredits: entry.marketCapCredits,
    sharesSold: entry.sharesSold,
    sharesCap: entry.sharesCap,
    createdAt: createdAtMs,
    updatedAt: updatedAtMs,
  };
}

export async function syncPublicCollectionToFirestore(entry: PublicCollectionEntry): Promise<void> {
  if (!firestoreEnabled()) return;
  try {
    const db = await getDb();
    const updatedAtMs = Date.now();
    await db
      .collection("public_collections")
      .doc(entry.id)
      .set(toFirestoreDoc(entry, updatedAtMs), { merge: true });
  } catch (err) {
    console.error(`[studio] public_collections sync failed for ${entry.id}:`, err);
  }
}

export async function syncPublicCollectionLikes(
  studioCollectionId: string,
  likesCount: number,
): Promise<void> {
  if (!firestoreEnabled()) return;
  try {
    const db = await getDb();
    await db
      .collection("public_collections")
      .doc(`pub_${studioCollectionId}`)
      .set({ likesCount, updatedAt: Date.now() }, { merge: true });
  } catch (err) {
    console.error(`[studio] public_collections likes sync failed for ${studioCollectionId}:`, err);
  }
}

export async function listPublicCollectionsFromFirestore(
  opts: { limit?: number; creatorId?: string } = {},
): Promise<PublicCollectionEntry[]> {
  if (!firestoreEnabled()) return [];

  const db = await getDb();
  let q = db.collection("public_collections").orderBy("updatedAt", "desc");
  if (opts.creatorId) {
    q = db
      .collection("public_collections")
      .where("creatorId", "==", opts.creatorId)
      .orderBy("updatedAt", "desc");
  }

  const snap = await q.limit(opts.limit ?? 24).get();
  return snap.docs.map((doc) => {
    const d = doc.data();
    return {
      id: String(d.id ?? doc.id),
      rootId: String(d.rootId ?? doc.id),
      studioCollectionId: String(d.studioCollectionId ?? ""),
      creatorId: String(d.creatorId ?? ""),
      creatorName: String(d.creatorName ?? "Creator"),
      creatorAvatar: typeof d.creatorAvatar === "string" && d.creatorAvatar ? d.creatorAvatar : null,
      creatorTier: String(d.creatorTier ?? "Creator"),
      title: String(d.title ?? ""),
      subtitle: String(d.subtitle ?? ""),
      coverImageUrl: String(d.coverImageUrl ?? ""),
      members: Array.isArray(d.members) ? (d.members as string[]) : [],
      memberCount: Number(d.memberCount ?? 0),
      variantCount: Number(d.variantCount ?? 1),
      tags: Array.isArray(d.tags) ? (d.tags as string[]) : [],
      likesCount: Number(d.likesCount ?? 0),
      likedBy: Array.isArray(d.likedBy) ? (d.likedBy as string[]) : [],
      marketCapCredits: Number(d.marketCapCredits ?? 0),
      sharesSold: Number(d.sharesSold ?? 0),
      sharesCap: Number(d.sharesCap ?? 0),
      createdAt:
        typeof d.createdAt === "number"
          ? new Date(d.createdAt).toISOString()
          : String(d.createdAt ?? new Date().toISOString()),
      updatedAt:
        typeof d.updatedAt === "number"
          ? new Date(d.updatedAt).toISOString()
          : String(d.updatedAt ?? new Date().toISOString()),
    };
  });
}

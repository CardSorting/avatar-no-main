"use client";

import { getFirestore, collection, query, orderBy, limit, where, getDocs } from "firebase/firestore";
import { firebaseApp } from "./client";
import type { PublicCollectionEntry } from "@/lib/studio/discovery";

export interface ClientPublicCollection {
  id: string;
  studioCollectionId: string;
  creatorId: string;
  creatorName: string;
  title: string;
  subtitle: string;
  coverImageUrl: string;
  likesCount: number;
  marketCapCredits: number;
  sharesSold: number;
  sharesCap: number;
  updatedAt: number;
}

/** Maps client Firestore rows into the server discovery entry shape. */
export function clientRowToDiscoveryEntry(row: ClientPublicCollection): PublicCollectionEntry {
  const updatedIso = row.updatedAt
    ? new Date(row.updatedAt).toISOString()
    : new Date().toISOString();

  return {
    id: row.id,
    rootId: row.id,
    studioCollectionId: row.studioCollectionId,
    creatorId: row.creatorId,
    creatorName: row.creatorName,
    creatorAvatar: null,
    creatorTier: "Creator",
    title: row.title,
    subtitle: row.subtitle,
    coverImageUrl: row.coverImageUrl,
    members: row.coverImageUrl ? [row.coverImageUrl, row.coverImageUrl] : [],
    memberCount: 2,
    variantCount: 1,
    tags: [],
    likesCount: row.likesCount,
    likedBy: [],
    marketCapCredits: row.marketCapCredits,
    sharesSold: row.sharesSold,
    sharesCap: row.sharesCap,
    createdAt: updatedIso,
    updatedAt: updatedIso,
  };
}

/**
 * Client-readable discover feed from Firestore `public_collections`.
 * Writes remain server-authoritative; creators may like via security rules.
 */
export async function fetchPublicCollections(
  opts: { limit?: number; creatorId?: string } = {},
): Promise<ClientPublicCollection[]> {
  const db = getFirestore(firebaseApp());
  const cap = opts.limit ?? 24;

  const q = opts.creatorId
    ? query(
        collection(db, "public_collections"),
        where("creatorId", "==", opts.creatorId),
        orderBy("updatedAt", "desc"),
        limit(cap),
      )
    : query(collection(db, "public_collections"), orderBy("updatedAt", "desc"), limit(cap));

  const snap = await getDocs(q);
  return snap.docs.map((doc) => {
    const d = doc.data();
    return {
      id: String(d.id ?? doc.id),
      studioCollectionId: String(d.studioCollectionId ?? ""),
      creatorId: String(d.creatorId ?? ""),
      creatorName: String(d.creatorName ?? "Creator"),
      title: String(d.title ?? ""),
      subtitle: String(d.subtitle ?? ""),
      coverImageUrl: String(d.coverImageUrl ?? ""),
      likesCount: Number(d.likesCount ?? 0),
      marketCapCredits: Number(d.marketCapCredits ?? 0),
      sharesSold: Number(d.sharesSold ?? 0),
      sharesCap: Number(d.sharesCap ?? 0),
      updatedAt: Number(d.updatedAt ?? 0),
    };
  });
}

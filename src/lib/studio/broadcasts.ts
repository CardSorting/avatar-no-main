import { broadcast, topics } from "../events/bus";
import type { CreatorCollection, CreatorShare, RecentMint } from "./types";

/**
 * Studio realtime broadcasts — mirrors marketplace/broadcasts.ts.
 */

type CollectionMap = Record<string, unknown>;

function str(map: CollectionMap, key: string): string | null {
  const v = map[key];
  return typeof v === "string" && v !== "" ? v : null;
}

function fanOut(collectionMap: CollectionMap, event: string, payload: unknown): void {
  const id = str(collectionMap, "id");
  if (id) broadcast(topics.studioCollection(id), event, payload);
  broadcast(topics.studioBrowse(), event, payload);
}

export function collectionPublished(collectionMap: CollectionMap): void {
  fanOut(collectionMap, "collection_published", { collection: collectionMap });
}

export function shareMinted(
  collectionMap: CollectionMap,
  share: CreatorShare,
  mint: RecentMint,
): void {
  fanOut(collectionMap, "share_minted", { collection: collectionMap, share, mint });
  const creatorId = str(collectionMap, "creatorId");
  if (creatorId) {
    broadcast(topics.studioUser(creatorId), "royalty_earned", {
      collectionId: str(collectionMap, "id"),
      mintPrice: share.mintPrice,
    });
  }
  broadcast(topics.studioUser(share.ownerId), "share_acquired", { share, mint });
}

export function collectionGraduated(collection: CreatorCollection): void {
  fanOut(
    { id: collection.id, creatorId: collection.creatorId },
    "collection_graduated",
    { collection },
  );
  broadcast(topics.studioUser(collection.creatorId), "collection_graduated", { collection });
}

export function shareSoldBack(
  collectionMap: CollectionMap,
  share: CreatorShare,
  creditsReturned: number,
): void {
  fanOut(collectionMap, "share_sold_back", { share, creditsReturned });
  broadcast(topics.studioUser(share.ownerId), "share_sold_back", { share, creditsReturned });
}

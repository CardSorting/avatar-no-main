import * as marketStore from "../marketplace/store";
import { getCreatorShare, getCreatorCollection, listSharesByOwner } from "./store";
import type { CreatorCollection, CreatorShare } from "./types";

export function isStudioShareId(id: string): boolean {
  return id.startsWith("csh_");
}

export function isStudioCollectionId(id: string): boolean {
  return id.startsWith("ccol_");
}

export function resolveStudioShare(collectibleId: string): CreatorShare | undefined {
  if (!isStudioShareId(collectibleId)) return undefined;
  const share = getCreatorShare(collectibleId);
  if (!share || share.soldBack || share.status !== "collected" || !share.variantImageUrl) {
    return undefined;
  }
  return share;
}

export function resolveStudioCollection(characterId: string): CreatorCollection | undefined {
  if (!isStudioCollectionId(characterId)) return undefined;
  return getCreatorCollection(characterId);
}

export function listStudioSellable(ownerUid: string): Array<Record<string, unknown>> {
  return listSharesByOwner(ownerUid)
    .filter((s) => s.status === "collected" && !s.soldBack && s.variantImageUrl)
    .filter((s) => !marketStore.findActiveAuctionByCollectible(s.id))
    .map((s) => {
      const collection = getCreatorCollection(s.collectionId);
      return {
        collectibleId: s.id,
        characterId: s.collectionId,
        variationId: String(s.shareIndex),
        displayName: collection ? `${collection.title} #${s.shareIndex}` : `Share #${s.shareIndex}`,
        characterName: collection?.title ?? "Studio collection",
        variationName: `Share #${s.shareIndex}`,
        imageUrl: s.variantImageUrl,
        referenceImageUrl: collection?.coverImageUrl ?? s.variantImageUrl,
        source: "studio",
        listingPath: `/marketplace/sell?item=${s.id}`,
      };
    });
}

export function studioHubPayload(collection: CreatorCollection, activeAuctions: number, floorPrice: number | null) {
  return {
    hub: {
      characterId: collection.id,
      characterName: collection.title,
      category: "Studio",
      activeAuctions,
      floorPrice,
    },
    character: {
      id: collection.id,
      name: collection.title,
      category: "Studio",
      portraitUrl: collection.coverImageUrl,
      subtitle: collection.subtitle,
      creatorName: collection.creatorName,
      studio: true,
    },
  };
}

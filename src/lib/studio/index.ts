import crypto from "node:crypto";
import { spendCredits, refundCredits, getUserCredits, payoutFromRevenue, collectFromUser } from "../credits";
import { getEntry } from "../credits/journal";
import { creditCost } from "../batches/orchestration";
import { startBatch } from "../batches/orchestration/engine";
import type { Batch } from "../batches/orchestration/model";
import { executeSyncAvatarGeneration } from "../generation/avatar-generation-gateway";
import { storeAvatarImage } from "../generation/image-storage";
import {
  mintPriceAt,
  shareSellQuote,
  sharesCap,
  creatorRoyaltyBps,
  launchFee,
} from "./bonding-curve";
import { headshotFromPhotoPrompt, customizeAvatarPrompt, mintVariantPrompt } from "./prompts";
import { customizationToRecipe, recipeStyleName, recipeSectionLines } from "./recipes";
import { validateCustomization, sanitizeTags, validateTitle } from "./validation";
import { reserveMintSlot, rollbackMintReserve, reserveSellBackSlot, rollbackSellBackReserve } from "./mint-reserve";
import { recordStudioMint, checkStudioMintWelfare } from "./welfare";
import { clawbackRoyaltyOnSell } from "./mint-lifecycle";
import { attachMintBatch } from "./registry";
import * as marketStore from "../marketplace/store";
import { collectionPublished, shareSoldBack } from "./broadcasts";
import { publishToDiscovery, syncDiscoveryStats } from "./discovery";
import {
  collectionToBrowseRow,
  collectionToMap,
  shareToMap,
  hotScore,
} from "./presenter";
import {
  createStudioAvatar,
  getStudioAvatar,
  listStudioAvatarsByUser,
  createCreatorCollection,
  getCreatorCollection,
  updateCreatorCollection,
  listCreatorCollections,
  createCreatorShare,
  listSharesByCollection,
  listSharesByOwner,
  getShareByRequestId,
  getShareBySellRequestId,
  getCreatorShare,
  updateCreatorShare,
  withCollectionLock,
  reconcileCollectionStatus,
} from "./store";
import type {
  CollectionBrowseRow,
  CreatorCollection,
  CreatorShare,
  StudioAvatar,
  StudioCustomization,
} from "./types";

export type StudioResult<T> = { ok: true; value: T } | { ok: false; error: string };

function newId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(8).toString("hex")}`;
}

function spendTxId(requestId: string): string {
  return `spend:${requestId}`;
}

async function generateAndStore(
  uid: string,
  input: Parameters<typeof executeSyncAvatarGeneration>[0],
  requestId: string,
): Promise<StudioResult<{ imageUrl: string }>> {
  const gen = await executeSyncAvatarGeneration(input);
  if (!gen.ok) return { ok: false, error: gen.error };

  const stored = await storeAvatarImage(gen.imageUrl, uid, requestId);
  if (!stored.ok) return { ok: false, error: "storage_failed" };
  return { ok: true, value: { imageUrl: stored.url } };
}

async function fetchBase64Image(imageUrl: string): Promise<StudioResult<string>> {
  if (!imageUrl.startsWith("http://") && !imageUrl.startsWith("https://") && !imageUrl.startsWith("/")) {
    return { ok: false, error: "invalid_image_url" };
  }
  const imageRes = await fetch(imageUrl);
  if (!imageRes.ok) return { ok: false, error: "base_image_fetch_failed" };
  const buf = Buffer.from(await imageRes.arrayBuffer());
  return { ok: true, value: buf.toString("base64") };
}

function getCollectionForRead(collectionId: string): CreatorCollection | undefined {
  return reconcileCollectionStatus(collectionId) ?? getCreatorCollection(collectionId);
}

/** Transform uploaded photo into headshot PFP base. */
export async function createHeadshotFromPhoto(
  uid: string,
  referenceImage: string,
  requestId: string,
): Promise<StudioResult<StudioAvatar>> {
  const cost = creditCost("generate");
  const reservation = spendCredits(uid, cost, { requestId, action: "studio_headshot" });
  if (!reservation.ok) return { ok: false, error: reservation.error };

  const gen = await generateAndStore(
    uid,
    {
      action: "generate",
      prompt: headshotFromPhotoPrompt(),
      referenceImage,
      generationMode: "image_to_image",
    },
    requestId,
  );
  if (!gen.ok) {
    refundCredits(uid, cost, requestId);
    return { ok: false, error: gen.error };
  }

  const avatar: StudioAvatar = {
    id: newId("sav"),
    userId: uid,
    kind: "headshot",
    imageUrl: gen.value.imageUrl,
    parentId: null,
    recipe: null,
    customization: null,
    createdAt: new Date().toISOString(),
  };
  createStudioAvatar(avatar);
  return { ok: true, value: avatar };
}

/** Apply art style / composition customization over a headshot base. */
export async function customizeStudioAvatar(
  uid: string,
  headshotId: string,
  customization: StudioCustomization,
  requestId: string,
): Promise<StudioResult<StudioAvatar>> {
  const presetErr = validateCustomization(customization);
  if (presetErr) return { ok: false, error: presetErr };

  const base = getStudioAvatar(headshotId);
  if (!base || base.userId !== uid) return { ok: false, error: "avatar_not_found" };
  if (base.kind !== "headshot" && base.kind !== "styled") {
    return { ok: false, error: "invalid_base_kind" };
  }

  const cost = creditCost("edit");
  const reservation = spendCredits(uid, cost, { requestId, action: "studio_customize" });
  if (!reservation.ok) return { ok: false, error: reservation.error };

  const styleName = recipeStyleName(customization);
  const prompt = customizeAvatarPrompt(customization, styleName);

  const img = await fetchBase64Image(base.imageUrl);
  if (!img.ok) {
    refundCredits(uid, cost, requestId);
    return { ok: false, error: img.error };
  }

  const gen = await generateAndStore(
    uid,
    { action: "edit", instruction: prompt, base64Image: img.value },
    requestId,
  );
  if (!gen.ok) {
    refundCredits(uid, cost, requestId);
    return { ok: false, error: gen.error };
  }

  const recipe = customizationToRecipe(customization);
  const avatar: StudioAvatar = {
    id: newId("sav"),
    userId: uid,
    kind: "styled",
    imageUrl: gen.value.imageUrl,
    parentId: headshotId,
    recipe,
    customization,
    createdAt: new Date().toISOString(),
  };
  createStudioAvatar(avatar);
  return { ok: true, value: avatar };
}

/** Publish a styled avatar as a creator collection with attached recipe. */
export function publishCreatorCollection(
  uid: string,
  avatarId: string,
  meta: { title: string; subtitle?: string; tags?: string[] },
  creatorProfile: { name: string; avatar: string | null },
): StudioResult<CreatorCollection> {
  const titleErr = validateTitle(meta.title);
  if (titleErr) return { ok: false, error: titleErr };

  const avatar = getStudioAvatar(avatarId);
  if (!avatar || avatar.userId !== uid) return { ok: false, error: "avatar_not_found" };
  if (avatar.kind !== "styled" || !avatar.recipe || !avatar.customization) {
    return { ok: false, error: "avatar_not_styled" };
  }

  const existing = listCreatorCollections({ creatorId: uid }).find((c) => c.baseAvatarId === avatarId);
  if (existing) return { ok: true, value: existing };

  const fee = launchFee();
  if (fee > 0) {
    const launchId = `studio_launch:${avatarId}`;
    if (!getEntry(`spend:${launchId}`)) {
      const pay = spendCredits(uid, fee, { requestId: launchId, action: "studio_launch" });
      if (!pay.ok) return { ok: false, error: pay.error };
    }
  }

  const cap = sharesCap();
  const collection: CreatorCollection = {
    id: newId("ccol"),
    creatorId: uid,
    creatorName: creatorProfile.name,
    creatorAvatar: creatorProfile.avatar,
    title: meta.title.trim().slice(0, 200),
    subtitle: (meta.subtitle ?? "Creator PFP collection").trim().slice(0, 200),
    coverImageUrl: avatar.imageUrl,
    baseAvatarId: avatarId,
    recipe: avatar.recipe,
    customization: avatar.customization,
    status: "active",
    sharesSold: 0,
    nextShareIndex: 1,
    sharesCap: cap,
    marketCapCredits: 0,
    creatorEarningsCredits: 0,
    creatorRoyaltyBps: creatorRoyaltyBps(),
    mintedVariants: [avatar.imageUrl],
    tags: sanitizeTags(meta.tags ?? []),
    likesCount: 0,
    version: 0,
    graduatedAt: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  createCreatorCollection(collection);
  publishToDiscovery(collection);
  collectionPublished(collectionToMap(collection));
  return { ok: true, value: collection };
}

/** Mint a share on the bonding curve — async batch generation (gacha pull pattern). */
export async function mintCollectionShare(
  uid: string,
  collectionId: string,
  requestId: string,
  _minterProfile: { name: string },
): Promise<
  StudioResult<{ share: CreatorShare; collection: CreatorCollection; batch: Batch; duplicate?: boolean }>
> {
  const welfare = checkStudioMintWelfare(uid);
  if (!welfare.ok) return { ok: false, error: welfare.error };

  const existingShare = getShareByRequestId(requestId);
  if (existingShare) {
    const collection = getCollectionForRead(existingShare.collectionId);
    if (collection) {
      const batch: Batch = {
        id: existingShare.batchId ?? `batch_${existingShare.id}`,
        userId: uid,
        status: existingShare.status === "pending" ? "running" : "completed",
        totalJobs: 1,
        completedJobs: existingShare.status === "collected" ? 1 : 0,
        failedJobs: existingShare.status === "failed" ? 1 : 0,
        cancelledJobs: 0,
        webhookUrl: null,
        createdAt: existingShare.createdAt,
        updatedAt: existingShare.createdAt,
      };
      return { ok: true, value: { share: existingShare, collection, batch, duplicate: true } };
    }
  }

  return withCollectionLock(collectionId, async () => {
    const collection = getCollectionForRead(collectionId);
    if (!collection) return { ok: false, error: "collection_not_found" };
    if (uid === collection.creatorId) {
      return { ok: false, error: "creator_cannot_mint" };
    }

    const reserve = await reserveMintSlot(collectionId);
    if (!reserve.ok) return { ok: false, error: reserve.error };
    const { price, shareIndex, royalty } = reserve;

    const reservation = spendCredits(uid, price, { requestId, action: "studio_mint" });
    if (!reservation.ok) {
      await rollbackMintReserve(collectionId, price, royalty);
      return { ok: false, error: reservation.error };
    }

    const baseAvatar = getStudioAvatar(collection.baseAvatarId);
    if (!baseAvatar) {
      refundCredits(uid, price, requestId);
      await rollbackMintReserve(collectionId, price, royalty);
      return { ok: false, error: "base_avatar_missing" };
    }

    const shareId = newId("csh");
    const share: CreatorShare = {
      id: shareId,
      collectionId,
      ownerId: uid,
      mintPrice: price,
      variantImageUrl: null,
      shareIndex,
      status: "pending",
      batchId: null,
      requestId,
      sellRequestId: null,
      soldBack: false,
      soldBackAt: null,
      soldBackPrice: null,
      createdAt: new Date().toISOString(),
    };
    createCreatorShare(share);

    if (royalty > 0) {
      const payout = payoutFromRevenue(collection.creatorId, royalty, {
        txId: `studio_royalty:${requestId}`,
        reason: "studio_mint_royalty",
        collectionId,
      });
      if (!payout.ok) {
        refundCredits(uid, price, requestId);
        await rollbackMintReserve(collectionId, price, royalty);
        return { ok: false, error: payout.error };
      }
    }

    const sections = recipeSectionLines(collection.recipe);
    const prompt = mintVariantPrompt(collection.title, sections);

    const batchRes = startBatch(
      uid,
      [
        {
          kind: "edit",
          prompt,
          referenceImage: baseAvatar.imageUrl,
          generationMode: "image_to_image",
          collectionId,
        },
      ],
      { creditCost: price, pullId: requestId },
    );

    if (!batchRes.ok) {
      refundCredits(uid, price, requestId);
      if (royalty > 0) {
        collectFromUser(collection.creatorId, royalty, {
          txId: `studio_royalty_clawback:${requestId}`,
          reason: "studio_mint_batch_failed",
          collectionId,
        });
      }
      updateCreatorShare(shareId, { status: "failed", soldBack: true });
      await rollbackMintReserve(collectionId, price, royalty);
      return { ok: false, error: batchRes.error };
    }

    attachMintBatch(shareId, batchRes.batch.id);
    updateCreatorShare(shareId, { batchId: batchRes.batch.id });

    recordStudioMint(uid);

    const updated = getCollectionForRead(collectionId)!;
    syncDiscoveryStats(updated);
    const pendingShare = getCreatorShare(shareId)!;
    return { ok: true, value: { share: pendingShare, collection: updated, batch: batchRes.batch } };
  });
}

/** Sell a share back to the bonding curve (per-key quote: 85% of mint price). */
export async function sellCollectionShare(
  uid: string,
  shareId: string,
  requestId: string,
): Promise<StudioResult<{ share: CreatorShare; collection: CreatorCollection; creditsReturned: number; duplicate?: boolean }>> {
  if (getEntry(`studio_sell:${requestId}`)) {
    const share = getShareBySellRequestId(requestId);
    if (share) {
      const collection = getCollectionForRead(share.collectionId);
      if (collection) {
        return {
          ok: true,
          value: {
            share,
            collection,
            creditsReturned: share.soldBackPrice ?? shareSellQuote(share.mintPrice),
            duplicate: true,
          },
        };
      }
    }
  }

  const share = getCreatorShare(shareId);
  if (!share || share.ownerId !== uid) return { ok: false, error: "share_not_found" };
  if (share.soldBack || share.status !== "collected") return { ok: false, error: "already_sold_back" };
  if (marketStore.findActiveAuctionByCollectible(shareId)) {
    return { ok: false, error: "share_listed_on_marketplace" };
  }

  return withCollectionLock(share.collectionId, async () => {
    const sellPricePreview = shareSellQuote(share.mintPrice);
    if (sellPricePreview <= 0) return { ok: false, error: "cannot_sell" };

    const reserve = await reserveSellBackSlot(shareId, uid, requestId);
    if (!reserve.ok) return { ok: false, error: reserve.error };
    const { collection: updated, share: updatedShare, sellPrice, royalty } = reserve;

    const payout = payoutFromRevenue(uid, sellPrice, {
      txId: `studio_sell:${requestId}`,
      reason: "studio_share_sell_back",
      collectionId: updated.id,
    });
    if (!payout.ok) {
      await rollbackSellBackReserve(shareId, share.mintPrice, royalty);
      return { ok: false, error: payout.error };
    }

    clawbackRoyaltyOnSell(updated.creatorId, share.mintPrice, requestId, updated.id);

    shareSoldBack(collectionToMap(updated), updatedShare, sellPrice);
    syncDiscoveryStats(updated);
    return { ok: true, value: { share: updatedShare, collection: updated, creditsReturned: sellPrice } };
  });
}

export function toBrowseRow(c: CreatorCollection): CollectionBrowseRow {
  return collectionToBrowseRow(c);
}

export function browseCollections(
  opts: Parameters<typeof listCreatorCollections>[0],
): CollectionBrowseRow[] {
  return listCreatorCollections({ ...opts, hotScoreFn: hotScore }).map(collectionToBrowseRow);
}

export {
  listStudioAvatarsByUser,
  getStudioAvatar,
  getCreatorCollection,
  getCollectionForRead,
  getCreatorShare,
  listCreatorCollections,
  listSharesByCollection,
  listSharesByOwner,
  getUserCredits,
  collectionToMap,
  shareToMap,
  hotScore,
  checkStudioMintWelfare,
};

export { studioWelfareSummary } from "./welfare";
export { toggleCollectionLike, userLikedCollection, likesCount } from "./likes";

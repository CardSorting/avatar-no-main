import crypto from "node:crypto";
import { loadIndex, findCharacter, portraitUrl, teasePortraitUrl } from "../gacha/catalog";
import {
  listInventory,
  listCollected,
  getCollectible,
  transferOwnership,
} from "../gacha/registry";
import { balance, record } from "../credits/journal";
import { userAccount, REVENUE } from "../credits/accounts";
import { ensureUserCredits } from "../credits";
import { listCreatorCollections } from "../studio/store";
import {
  resolveStudioShare,
  resolveStudioCollection,
  listStudioSellable,
  studioHubPayload,
  isStudioShareId,
} from "../studio/marketplace-bridge";
import { transferShareOwnership } from "../studio/store";
import * as broadcasts from "./broadcasts";
import { recordSale, listForCharacter } from "./price-history";
import { listSaved, isSaved, toggleSaved, parseListingKey } from "./saved-listings";
import {
  type Auction,
  type AuctionStatus,
  auctionToMap,
  isActive,
  minimumBid,
  DEFAULT_DURATION_SECONDS,
} from "./auction";
import * as store from "./store";

/**
 * Avatar auction marketplace organized by base-character collections.
 * Port of legacy Elixir marketplace.ex.
 *
 * Each base character has one shared marketplace collection (character hub).
 * Bids escrow credits at bid time (bidder -> revenue, refunding the prior
 * bidder); settlement moves revenue -> seller and transfers the collectible.
 * Ledger postings mirror Marketplace.escrow_bid/3 + transfer_sale_credits/4.
 */

export interface CharacterHub {
  characterId: string;
  characterName: string;
  category: string;
  imageUrl: string | null;
  activeAuctions: number;
  floorPrice: number | null;
}

export type MarketResult<T> = { ok: true; value: T } | { ok: false; error: string };

function characterNameIndex(): Map<string, string> {
  const names = new Map(loadIndex().characters.map((c) => [c.id, c.name]));
  for (const c of listCreatorCollections()) names.set(c.id, c.title);
  return names;
}

const SECONDARY_ROYALTY_BPS = Number(process.env.STUDIO_SECONDARY_ROYALTY_BPS ?? 500);

function hubStats(active: Auction[]): { activeAuctions: number; floorPrice: number | null } {
  if (active.length === 0) return { activeAuctions: 0, floorPrice: null };
  const floor = Math.min(...active.map((a) => minimumBid(a)));
  return { activeAuctions: active.length, floorPrice: floor };
}

// ---- Browse / read APIs (Marketplace.browse_characters / overview / etc.) ----

/** Browse all catalog characters merged with marketplace stats (OpenSea-style). */
export function browseHubs(category?: string): CharacterHub[] {
  const index = loadIndex();
  const characters = category
    ? index.characters.filter((c) => c.category === category)
    : index.characters;

  const gachaHubs = characters.map((character) => {
    const active = store.listAuctions(character.id, { status: "active" }).filter(isActive);
    const stats = hubStats(active);
    return {
      characterId: character.id,
      characterName: character.name,
      category: character.category,
      imageUrl: portraitUrl(character),
      activeAuctions: stats.activeAuctions,
      floorPrice: stats.floorPrice,
    };
  });

  const studioHubs: CharacterHub[] =
    category && category !== "Studio"
      ? []
      : listCreatorCollections()
          .filter((c) => c.status === "active" || c.status === "graduated")
          .map((collection) => {
            const active = store.listAuctions(collection.id, { status: "active" }).filter(isActive);
            const stats = hubStats(active);
            return {
              characterId: collection.id,
              characterName: collection.title,
              category: "Studio",
              imageUrl: collection.coverImageUrl,
              activeAuctions: stats.activeAuctions,
              floorPrice: stats.floorPrice,
            };
          });

  return [...gachaHubs, ...studioHubs].sort(
    (a, b) => b.activeAuctions - a.activeAuctions || a.characterName.localeCompare(b.characterName),
  );
}

/** Character hub + its active auctions (Marketplace.get_character_marketplace/1). */
export function getCharacterMarketplace(characterId: string): MarketResult<Record<string, unknown>> {
  const studioCollection = resolveStudioCollection(characterId);
  if (studioCollection) {
    const active = store.listAuctions(characterId, { status: "active" }).filter(isActive);
    const stats = hubStats(active);
    return {
      ok: true,
      value: {
        ...studioHubPayload(studioCollection, stats.activeAuctions, stats.floorPrice),
        auctions: active.map(auctionToMap),
      },
    };
  }

  const character = findCharacter(characterId);
  if (!character) return { ok: false, error: "character_not_found" };
  const active = store.listAuctions(characterId, { status: "active" }).filter(isActive);
  const stats = hubStats(active);
  return {
    ok: true,
    value: {
      hub: {
        characterId,
        characterName: character.name,
        category: character.category,
        activeAuctions: stats.activeAuctions,
        floorPrice: stats.floorPrice,
      },
      character: {
        id: character.id,
        name: character.name,
        category: character.category,
        portraitUrl: portraitUrl(character),
      },
      auctions: active.map(auctionToMap),
    },
  };
}

/** A single listing with character context (Marketplace.get_listing/2). */
export function getListing(
  characterId: string,
  auctionId: string,
  uid: string | null = null,
): MarketResult<Record<string, unknown>> {
  const auction = store.getAuction(characterId, auctionId);
  if (!auction) return { ok: false, error: "not_found" };

  const studioCollection = resolveStudioCollection(characterId);
  if (studioCollection) {
    return {
      ok: true,
      value: {
        listing: auctionToMap(auction),
        character: {
          id: studioCollection.id,
          name: studioCollection.title,
          category: "Studio",
          portraitUrl: studioCollection.coverImageUrl,
          studio: true,
        },
        saved: isSaved(uid, characterId, auctionId),
      },
    };
  }

  const character = findCharacter(characterId);
  if (!character) return { ok: false, error: "character_not_found" };
  return {
    ok: true,
    value: {
      listing: auctionToMap(auction),
      character: { id: character.id, name: character.name, category: character.category },
      saved: isSaved(uid, characterId, auctionId),
    },
  };
}

/** Recent completed sales across all characters (Marketplace.recent_sales/1). */
export function recentSales(limit = 12): Array<Record<string, unknown>> {
  const names = characterNameIndex();
  return store.listRecentSales(limit).map((a) => ({
    ...auctionToMap(a),
    characterName: names.get(a.characterId) ?? a.characterId,
  }));
}

/** Active auctions ending within the next hour, soonest first. */
export function endingSoonAuctions(limit = 4): Array<Record<string, unknown>> {
  const names = characterNameIndex();
  const now = Date.now();
  return store
    .listAllAuctions({ status: "active" })
    .filter(isActive)
    .filter((a) => {
      const ms = new Date(a.endsAt).getTime() - now;
      return ms > 0 && ms <= 3600 * 1000;
    })
    .sort((a, b) => a.endsAt.localeCompare(b.endsAt))
    .slice(0, limit)
    .map((a) => ({
      ...auctionToMap(a),
      characterName: names.get(a.characterId) ?? a.characterId,
    }));
}

function attachNames(auctions: Auction[]): Array<Record<string, unknown>> {
  const names = characterNameIndex();
  return auctions.map((a) => ({ ...auctionToMap(a), characterName: names.get(a.characterId) ?? a.characterId }));
}

export function listSellerAuctions(sellerUid: string) {
  return attachNames(store.listAllAuctions({ sellerUid, status: "active" }).filter(isActive));
}
export function listBidderAuctions(bidderUid: string) {
  return attachNames(store.listAllAuctions({ bidderUid, status: "active" }).filter(isActive));
}
export function listBuyerPurchases(buyerUid: string) {
  return attachNames(store.listAllAuctions({ buyerUid, status: "sold" }));
}
export function listSellerSales(sellerUid: string) {
  return attachNames(store.listAllAuctions({ sellerUid, status: "sold" }));
}

// ---- Inventory: collection + sellable (Marketplace.list_collection / sellable) ----

/** The user's inventory annotated with marketplace listing state. */
export function listCollection(ownerUid: string): Array<Record<string, unknown>> {
  return listInventory(ownerUid).map((entry) => {
    const character = findCharacter(entry.characterId);
    const referenceImageUrl = character ? teasePortraitUrl(character) : null;
    const base = {
      collectibleId: entry.collectibleId,
      characterId: entry.characterId,
      variationId: entry.variationId,
      displayName: entry.displayName,
      characterName: entry.characterName,
      variationName: entry.variationName,
      imageUrl: entry.imageUrl,
      referenceImageUrl,
      batchId: entry.batchId,
      collectedAt: entry.collectedAt,
    };
    if (entry.status === "pending") {
      return {
        ...base,
        listingStatus: "generating",
        listingStatusLabel: "Generating",
        actionLabel: "Open pack",
        listingPath: `/forge/packs/${entry.collectibleId}`,
      };
    }
    const active = store.findActiveAuctionByCollectible(entry.collectibleId);
    if (active) {
      return {
        ...base,
        listingStatus: "listed",
        listingStatusLabel: "Listed",
        actionLabel: "View listing",
        auctionId: active.id,
        listingPath: `/marketplace/characters/${active.characterId}/listings/${active.id}`,
      };
    }
    return { ...base, listingStatus: "owned", listingStatusLabel: "Owned", actionLabel: "Sell" };
  });
}

/** Collected avatars the user can list (not already on the market). */
export function listSellable(ownerUid: string): Array<Record<string, unknown>> {
  const gacha = listCollected(ownerUid)
    .filter(
      (e) => e.imageUrl && e.imageUrl !== "" && !store.findActiveAuctionByCollectible(e.collectibleId),
    )
    .map((e) => {
      const character = findCharacter(e.characterId);
      return {
        collectibleId: e.collectibleId,
        characterId: e.characterId,
        variationId: e.variationId,
        displayName: e.displayName,
        characterName: e.characterName,
        variationName: e.variationName,
        imageUrl: e.imageUrl,
        referenceImageUrl: character ? teasePortraitUrl(character) : null,
        source: "gacha",
      };
    });
  return [...gacha, ...listStudioSellable(ownerUid)];
}

// ---- Mutations (create / bid / cancel / settle) ----

function uniqueAuctionId(): string {
  return "auc_" + crypto.randomBytes(8).toString("hex");
}

/** Creates an auction for an owned collectible (Marketplace.create_auction/2). */
export function createAuction(
  sellerUid: string,
  attrs: { collectibleId?: string; startPrice?: number; durationSeconds?: number; title?: string; description?: string },
): MarketResult<Record<string, unknown>> {
  const collectibleId = attrs.collectibleId;
  if (!collectibleId) return { ok: false, error: "missing_collectible_id" };

  if (isStudioShareId(collectibleId)) {
    return createStudioAuction(sellerUid, collectibleId, attrs);
  }

  const entry = getCollectible(collectibleId);
  if (!entry) return { ok: false, error: "collectible_not_found" };
  if (entry.ownerUid !== sellerUid) return { ok: false, error: "not_owner" };
  if (entry.status !== "collected") return { ok: false, error: "collectible_not_collected" };
  if (!entry.imageUrl) return { ok: false, error: "missing_avatar_image" };
  if (store.findActiveAuctionByCollectible(collectibleId)) return { ok: false, error: "already_listed" };

  const startPrice = Number(attrs.startPrice);
  if (!Number.isInteger(startPrice) || startPrice <= 0) return { ok: false, error: "invalid_start_price" };

  const character = findCharacter(entry.characterId);
  if (!character) return { ok: false, error: "character_not_found" };

  const now = new Date();
  const durationSeconds =
    attrs.durationSeconds && attrs.durationSeconds > 0 ? attrs.durationSeconds : DEFAULT_DURATION_SECONDS;

  const auction: Auction = {
    id: uniqueAuctionId(),
    characterId: entry.characterId,
    variationId: entry.variationId,
    collectibleId,
    sellerUid,
    imageUrl: entry.imageUrl,
    title: attrs.title ?? `${entry.characterName ?? character.name} \u2014 ${entry.variationName}`,
    description: attrs.description ?? null,
    status: "active",
    startPrice,
    currentBid: 0,
    highestBidderUid: null,
    bidCount: 0,
    startsAt: now.toISOString(),
    endsAt: new Date(now.getTime() + durationSeconds * 1000).toISOString(),
    soldAt: null,
    buyerUid: null,
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
  };
  store.createAuction(auction);
  const map = auctionToMap(auction);
  broadcasts.listingCreated(map);
  return { ok: true, value: map };
}

function createStudioAuction(
  sellerUid: string,
  collectibleId: string,
  attrs: { startPrice?: number; durationSeconds?: number; title?: string; description?: string },
): MarketResult<Record<string, unknown>> {
  const share = resolveStudioShare(collectibleId);
  if (!share) return { ok: false, error: "collectible_not_found" };
  if (share.ownerId !== sellerUid) return { ok: false, error: "not_owner" };
  if (store.findActiveAuctionByCollectible(collectibleId)) return { ok: false, error: "already_listed" };

  const collection = resolveStudioCollection(share.collectionId);
  if (!collection) return { ok: false, error: "character_not_found" };

  const startPrice = Number(attrs.startPrice);
  if (!Number.isInteger(startPrice) || startPrice <= 0) return { ok: false, error: "invalid_start_price" };

  const now = new Date();
  const durationSeconds =
    attrs.durationSeconds && attrs.durationSeconds > 0 ? attrs.durationSeconds : DEFAULT_DURATION_SECONDS;

  const auction: Auction = {
    id: uniqueAuctionId(),
    characterId: share.collectionId,
    variationId: String(share.shareIndex),
    collectibleId,
    sellerUid,
    imageUrl: share.variantImageUrl!,
    title: attrs.title ?? `${collection.title} #${share.shareIndex}`,
    description: attrs.description ?? null,
    status: "active",
    startPrice,
    currentBid: 0,
    highestBidderUid: null,
    bidCount: 0,
    startsAt: now.toISOString(),
    endsAt: new Date(now.getTime() + durationSeconds * 1000).toISOString(),
    soldAt: null,
    buyerUid: null,
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
  };
  store.createAuction(auction);
  const map = auctionToMap(auction);
  broadcasts.listingCreated(map);
  return { ok: true, value: map };
}

/** Places a bid on an active auction with credit escrow (Marketplace.place_bid/4). */
export function placeBid(
  bidderUid: string,
  characterId: string,
  auctionId: string,
  amount: number,
): MarketResult<Record<string, unknown>> {
  const auction = store.getAuction(characterId, auctionId);
  if (!auction) return { ok: false, error: "not_found" };
  if (!isActive(auction)) return { ok: false, error: "auction_not_active" };
  if (auction.sellerUid === bidderUid) return { ok: false, error: "cannot_bid_on_own_auction" };
  if (!Number.isInteger(amount) || amount < minimumBid(auction)) return { ok: false, error: "bid_too_low" };

  // Escrow postings (Marketplace.escrow_bid/3): bidder -> revenue, refund prior
  // bidder, net revenue delta = amount - previousBid.
  const previousUid = auction.highestBidderUid;
  const previousBid = auction.currentBid;
  const ensured = ensureUserCredits(bidderUid);
  if (!ensured.ok) return { ok: false, error: ensured.error };
  const requiredCredits = previousUid === bidderUid ? amount - previousBid : amount;
  if (balance(userAccount(bidderUid)) < requiredCredits) {
    return { ok: false, error: "insufficient_credits" };
  }
  const bidSeq = auction.bidCount + 1;
  const txId = `marketplace_bid:${auction.id}:${bidSeq}`;
  const revenueDelta = amount - previousBid;

  const postings = [{ account: userAccount(bidderUid), amount: -amount }];
  if (previousUid && previousBid > 0) postings.push({ account: userAccount(previousUid), amount: previousBid });
  postings.push({ account: REVENUE, amount: revenueDelta });

  const res = record(txId, "marketplace_bid", postings, {
    uid: bidderUid,
    auctionId: auction.id,
    amount,
    previousBidderUid: previousUid,
    previousBid,
  });
  // Duplicate tx ids are idempotent (record returns ok with duplicate=true).
  if (!res.ok) return { ok: false, error: res.error };

  const updated = store.updateAuction(characterId, auctionId, {
    currentBid: amount,
    highestBidderUid: bidderUid,
    bidCount: auction.bidCount + 1,
  });
  const map = auctionToMap(updated as Auction);
  broadcasts.bidPlaced(map, { previousBidderUid: previousUid, previousBid });
  return { ok: true, value: map };
}

/** Cancels an auction (seller only, no bids) — Marketplace.cancel_auction/3. */
export function cancelAuction(
  sellerUid: string,
  characterId: string,
  auctionId: string,
): MarketResult<Record<string, unknown>> {
  const auction = store.getAuction(characterId, auctionId);
  if (!auction) return { ok: false, error: "not_found" };
  if (auction.sellerUid !== sellerUid) return { ok: false, error: "forbidden" };
  if (auction.bidCount > 0) return { ok: false, error: "auction_has_bids" };
  if (!isActive(auction)) return { ok: false, error: "auction_not_active" };

  const updated = store.updateAuction(characterId, auctionId, { status: "cancelled" });
  const map = auctionToMap(updated as Auction);
  broadcasts.cancelled(map);
  return { ok: true, value: map };
}

/** Settles an ended auction: revenue -> seller + ownership transfer (settle_auction/2). */
export function settleAuction(characterId: string, auctionId: string): MarketResult<Record<string, unknown>> {
  const auction = store.getAuction(characterId, auctionId);
  if (!auction) return { ok: false, error: "not_found" };
  if (auction.status !== "active") return { ok: false, error: "auction_not_active" };
  if (new Date(auction.endsAt).getTime() > Date.now()) return { ok: false, error: "auction_still_active" };

  // No bids -> expire.
  if (auction.bidCount === 0 || !auction.highestBidderUid) {
    const expired = store.updateAuction(characterId, auctionId, { status: "expired" });
    const map = auctionToMap(expired as Auction);
    broadcasts.settled(map);
    return { ok: true, value: map };
  }

  const buyerUid = auction.highestBidderUid;
  const amount = auction.currentBid;

  const saleTx = `marketplace_sale:${auction.id}`;
  const studioCollection = isStudioShareId(auction.collectibleId)
    ? resolveStudioCollection(characterId)
    : undefined;
  const secondaryRoyalty =
    studioCollection && SECONDARY_ROYALTY_BPS > 0
      ? Math.floor((amount * SECONDARY_ROYALTY_BPS) / 10_000)
      : 0;
  const sellerProceeds = amount - secondaryRoyalty;

  const salePostings = [
    { account: REVENUE, amount: -amount },
    { account: userAccount(auction.sellerUid), amount: sellerProceeds },
  ];
  if (secondaryRoyalty > 0 && studioCollection) {
    salePostings.push({ account: userAccount(studioCollection.creatorId), amount: secondaryRoyalty });
  }

  const saleRes = record(
    saleTx,
    "marketplace_sale",
    salePostings,
    {
      uid: buyerUid,
      sellerUid: auction.sellerUid,
      amount,
      auctionId: auction.id,
      secondaryRoyalty,
      creatorId: studioCollection?.creatorId,
    },
  );
  if (!saleRes.ok) return { ok: false, error: saleRes.error };

  const transfer = isStudioShareId(auction.collectibleId)
    ? transferShareOwnership(auction.collectibleId, auction.sellerUid, buyerUid)
    : transferOwnership(auction.collectibleId, auction.sellerUid, buyerUid);
  if (!transfer.ok) return { ok: false, error: transfer.error };

  const sold = store.updateAuction(characterId, auctionId, {
    status: "sold",
    buyerUid,
    soldAt: new Date().toISOString(),
  });
  const map = auctionToMap(sold as Auction);
  // Record a price-history snapshot with the post-sale floor (PriceHistory.record_sale/1).
  const remainingActive = store.listAuctions(characterId, { status: "active" }).filter(isActive);
  const floorPrice = hubStats(remainingActive).floorPrice;
  recordSale({
    characterId,
    auctionId,
    salePrice: amount,
    floorPrice,
    title: (sold as Auction).title,
    soldAt: (sold as Auction).soldAt ?? new Date().toISOString(),
  });
  broadcasts.settled(map);
  return { ok: true, value: map };
}

/** Settles all auctions past their end time (Marketplace.settle_due_auctions/0). */
export function settleDueAuctions(): { settled: number } {
  const due = store.listAllAuctions({ status: "active" }).filter((a) => !isActive(a));
  let settled = 0;
  for (const a of due) {
    const res = settleAuction(a.characterId, a.id);
    if (res.ok) settled += 1;
  }
  return { settled };
}

/** Active listings, optionally filtered (used by API/UI listing endpoints). */
export function listingsForCharacter(characterId: string): Array<Record<string, unknown>> {
  return store
    .listAuctions(characterId, { status: "active" })
    .filter(isActive)
    .map(auctionToMap);
}

// ---- price history (Marketplace.character_price_history/2) ----

export function characterPriceHistory(characterId: string, limit = 30): Array<Record<string, unknown>> {
  return listForCharacter(characterId, limit);
}

// ---- saved listings (Marketplace.toggle_saved_listing / list_saved_auctions) ----

export function savedListing(uid: string | null | undefined, characterId: string, auctionId: string): boolean {
  return isSaved(uid, characterId, auctionId);
}

export function toggleSavedListing(uid: string, characterId: string, auctionId: string): { saved: boolean } {
  return toggleSaved(uid, characterId, auctionId);
}

/** Active listings the user bookmarked, ending-soon first (Marketplace.list_saved_auctions/1). */
export function listSavedAuctions(uid: string): Array<Record<string, unknown>> {
  const names = characterNameIndex();
  const listings: Array<Record<string, unknown>> = [];
  for (const key of listSaved(uid)) {
    const parsed = parseListingKey(key);
    if (!parsed) continue;
    const auction = store.getAuction(parsed.characterId, parsed.auctionId);
    if (!auction || !isActive(auction)) continue;
    listings.push({ ...auctionToMap(auction), characterName: names.get(auction.characterId) ?? auction.characterId });
  }
  // ending-soon first, then by endsAt ascending.
  return listings.sort((a, b) => {
    const ea = a.endingSoon ? 0 : 1;
    const eb = b.endingSoon ? 0 : 1;
    if (ea !== eb) return ea - eb;
    return String(a.endsAt ?? "").localeCompare(String(b.endsAt ?? ""));
  });
}

export type { AuctionStatus };

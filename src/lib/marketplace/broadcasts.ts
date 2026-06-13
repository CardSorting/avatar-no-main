import { broadcast, topics } from "../events/bus";

/**
 * Marketplace realtime broadcasts.
 * Port of backend/lib/avatar_backend/marketplace/broadcasts.ex.
 *
 * `auctionMap` is the public auction shape (auctionToMap output). Events fan out
 * to the auction, character, browse, and ending-soon topics, plus per-user
 * topics for outbid / first-bid / sold notifications.
 */

type AuctionMap = Record<string, unknown>;

function str(map: AuctionMap, key: string): string | null {
  const v = map[key];
  return typeof v === "string" && v !== "" ? v : null;
}

function endingSoon(map: AuctionMap): boolean {
  const endsAt = str(map, "endsAt");
  if (!endsAt) return false;
  const ms = new Date(endsAt).getTime() - Date.now();
  return ms > 0 && ms <= 5 * 60 * 1000; // within 5 minutes (Presenter.ending_soon?)
}

function fanOut(map: AuctionMap, event: string, payload: AuctionMap): void {
  const id = str(map, "id");
  const characterId = str(map, "characterId");
  if (id) broadcast(topics.marketAuction(id), event, payload);
  if (characterId) broadcast(topics.marketCharacter(characterId), event, payload);
  broadcast(topics.marketBrowse(), event, payload);

  if (event === "settled" || event === "cancelled") {
    broadcast(topics.marketEndingSoon(), event, payload);
  } else if (event === "bid_placed" && endingSoon(map)) {
    broadcast(topics.marketEndingSoon(), event, payload);
  }
}

/** Broadcasts.bid_placed/2 — fan out + outbid + first-bid notifications. */
export function bidPlaced(
  auctionMap: AuctionMap,
  opts: { previousBidderUid?: string | null; previousBid?: number } = {},
): void {
  const previousUid = opts.previousBidderUid ?? null;
  const previousBid = opts.previousBid ?? 0;

  fanOut(auctionMap, "bid_placed", {
    auction: auctionMap,
    previousHighestBidderUid: previousUid,
    previousBid,
  });

  if (previousUid && previousUid !== str(auctionMap, "highestBidderUid")) {
    broadcast(topics.marketUser(previousUid), "outbid", {
      auctionId: str(auctionMap, "id"),
      characterId: str(auctionMap, "characterId"),
      refundAmount: previousBid,
    });
  }

  if (previousBid === 0 && auctionMap.bidCount === 1) {
    const sellerUid = str(auctionMap, "sellerUid");
    if (sellerUid) broadcast(topics.marketUser(sellerUid), "listing_first_bid", { auction: auctionMap });
  }
}

/** Broadcasts.settled/1 — fan out + acquired/sold notifications. */
export function settled(auctionMap: AuctionMap): void {
  fanOut(auctionMap, "settled", { auction: auctionMap });

  if (auctionMap.status === "sold") {
    const payload = {
      auctionId: str(auctionMap, "id"),
      characterId: str(auctionMap, "characterId"),
      collectibleId: str(auctionMap, "collectibleId"),
      salePrice: auctionMap.currentBid,
      title: str(auctionMap, "title"),
    };
    const buyerUid = str(auctionMap, "buyerUid");
    const sellerUid = str(auctionMap, "sellerUid");
    if (buyerUid) broadcast(topics.marketUser(buyerUid), "collectible_acquired", payload);
    if (sellerUid) broadcast(topics.marketUser(sellerUid), "collectible_sold", payload);
  }
}

/** Broadcasts.listing_created/1 — character + browse + ending-soon. */
export function listingCreated(auctionMap: AuctionMap): void {
  const payload = { auction: auctionMap };
  const characterId = str(auctionMap, "characterId");
  if (characterId) broadcast(topics.marketCharacter(characterId), "listing_created", payload);
  broadcast(topics.marketBrowse(), "listing_created", payload);
  if (endingSoon(auctionMap)) broadcast(topics.marketEndingSoon(), "listing_created", payload);
}

/** Broadcasts.cancelled/1 — fan out + seller notification. */
export function cancelled(auctionMap: AuctionMap): void {
  fanOut(auctionMap, "cancelled", { auction: auctionMap });
  const sellerUid = str(auctionMap, "sellerUid");
  if (sellerUid) {
    broadcast(topics.marketUser(sellerUid), "listing_cancelled", {
      auction: auctionMap,
      collectibleId: str(auctionMap, "collectibleId"),
    });
  }
}

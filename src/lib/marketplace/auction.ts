/**
 * Auction listing model.
 * Port of backend/lib/avatar_backend/marketplace/auction.ex.
 */

export type AuctionStatus = "active" | "sold" | "cancelled" | "expired";

export interface Auction {
  id: string;
  characterId: string;
  variationId: string;
  collectibleId: string;
  sellerUid: string;
  imageUrl: string | null;
  title: string | null;
  description: string | null;
  status: AuctionStatus;
  startPrice: number;
  currentBid: number;
  highestBidderUid: string | null;
  bidCount: number;
  startsAt: string;
  endsAt: string;
  soldAt: string | null;
  buyerUid: string | null;
  createdAt: string;
  updatedAt: string;
}

export const BID_INCREMENT = Number(process.env.MARKETPLACE_BID_INCREMENT ?? 1);
export const DEFAULT_DURATION_SECONDS = Number(
  process.env.MARKETPLACE_AUCTION_DURATION_SECONDS ?? 7 * 24 * 3600,
);

export function isActive(a: Auction): boolean {
  return a.status === "active" && new Date(a.endsAt).getTime() > Date.now();
}

export function minimumBid(a: Auction): number {
  return a.currentBid === 0 ? a.startPrice : a.currentBid + BID_INCREMENT;
}

/** camelCase API map with derived fields (Auction.to_map/1 + Presenter.enrich). */
export function auctionToMap(a: Auction): Record<string, unknown> {
  const endsAtMs = new Date(a.endsAt).getTime();
  const endingSoon = isActive(a) && endsAtMs - Date.now() <= 3600 * 1000;
  return {
    id: a.id,
    characterId: a.characterId,
    variationId: a.variationId,
    collectibleId: a.collectibleId,
    sellerUid: a.sellerUid,
    imageUrl: a.imageUrl,
    title: a.title,
    description: a.description,
    status: a.status,
    startPrice: a.startPrice,
    currentBid: a.currentBid,
    highestBidderUid: a.highestBidderUid,
    bidCount: a.bidCount,
    startsAt: a.startsAt,
    endsAt: a.endsAt,
    soldAt: a.soldAt,
    buyerUid: a.buyerUid,
    createdAt: a.createdAt,
    updatedAt: a.updatedAt,
    minimumBid: minimumBid(a),
    active: isActive(a),
    endingSoon,
  };
}

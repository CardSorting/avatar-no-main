import type { VariationRecipe } from "../types";

/** User-owned studio avatar in the creation pipeline. */
export type StudioAvatarKind = "upload" | "headshot" | "styled";

export type CollectionStatus = "active" | "sold_out" | "graduated";

export interface StudioAvatar {
  id: string;
  userId: string;
  kind: StudioAvatarKind;
  imageUrl: string;
  parentId: string | null;
  recipe: VariationRecipe | null;
  customization: StudioCustomization | null;
  createdAt: string;
}

/** User-facing customization knobs mapped to a structured recipe. */
export interface StudioCustomization {
  artStyleId: string;
  compositionId: string;
  backgroundId: string;
  expressionId: string;
  accentColor?: string | null;
}

export type ShareStatus = "pending" | "collected" | "failed";

/** Published creator collection — PUMP.fun-style economy without crypto. */
export interface CreatorCollection {
  id: string;
  creatorId: string;
  creatorName: string;
  creatorAvatar: string | null;
  title: string;
  subtitle: string;
  coverImageUrl: string;
  baseAvatarId: string;
  recipe: VariationRecipe;
  customization: StudioCustomization;
  status: CollectionStatus;
  /** Active (non-sold-back) shares in circulation */
  sharesSold: number;
  /** Monotonic serial for the next minted share (never reused after sell-back) */
  nextShareIndex: number;
  sharesCap: number;
  /** Cumulative credits raised from primary mints */
  marketCapCredits: number;
  /** Lifetime creator royalties earned */
  creatorEarningsCredits: number;
  creatorRoyaltyBps: number;
  mintedVariants: string[];
  tags: string[];
  likesCount: number;
  /** Optimistic concurrency for Firestore mint reservation */
  version?: number;
  graduatedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

/** A share purchased on the bonding curve. */
export interface CreatorShare {
  id: string;
  collectionId: string;
  ownerId: string;
  mintPrice: number;
  variantImageUrl: string | null;
  shareIndex: number;
  status: ShareStatus;
  batchId: string | null;
  requestId: string | null;
  sellRequestId: string | null;
  soldBack: boolean;
  soldBackAt: string | null;
  soldBackPrice: number | null;
  createdAt: string;
}

export interface CollectionBrowseRow {
  id: string;
  title: string;
  subtitle: string;
  coverImageUrl: string;
  creatorName: string;
  creatorAvatar: string | null;
  status: CollectionStatus;
  sharesSold: number;
  sharesCap: number;
  marketCapCredits: number;
  currentMintPrice: number;
  graduationProgress: number;
  fdvEstimate: number;
  tags: string[];
  createdAt: string;
  /** Derived sort keys */
  hotScore?: number;
  likesCount?: number;
}

export interface RecentMint {
  id: string;
  collectionId: string;
  collectionTitle: string;
  coverImageUrl: string;
  minterName: string;
  mintPrice: number;
  mintPriceLabel: string;
  shareIndex: number;
  variantImageUrl: string | null;
  mintedAt: string;
  timeAgoLabel: string;
}

export interface HolderRow {
  ownerId: string;
  shareCount: number;
  percentSupply: number;
  topVariantUrl: string | null;
  isKing: boolean;
}

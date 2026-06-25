import {
  mintPriceAt,
  fdvEstimate,
  graduationProgress,
  totalRaiseIfSoldOut,
  curvePreview,
  shareSellQuote,
} from "./bonding-curve";
import { humanizeRecipeId } from "../gacha/recipes";
import type {
  CollectionBrowseRow,
  CreatorCollection,
  CreatorShare,
  HolderRow,
  StudioCustomization,
} from "./types";
import { findPreset, ART_STYLES, COMPOSITIONS, BACKGROUNDS, EXPRESSIONS } from "./presets";

export function formatCredits(amount: number): string {
  return `${amount.toLocaleString("en-US")} cr`;
}

function statusLabel(status: CreatorCollection["status"]): string {
  switch (status) {
    case "graduated":
      return "Graduated";
    case "sold_out":
      return "Sold out";
    default:
      return "Live";
  }
}

export function customizationLabels(custom: StudioCustomization): Record<string, string> {
  return {
    artStyle: findPreset(ART_STYLES, custom.artStyleId)?.label ?? custom.artStyleId,
    composition: findPreset(COMPOSITIONS, custom.compositionId)?.label ?? custom.compositionId,
    background: findPreset(BACKGROUNDS, custom.backgroundId)?.label ?? custom.backgroundId,
    expression: findPreset(EXPRESSIONS, custom.expressionId)?.label ?? custom.expressionId,
  };
}

/** Hot score: recent activity weighted by market cap (for trending sort). */
export function hotScore(c: CreatorCollection): number {
  const progress = graduationProgress(c.sharesSold, c.sharesCap);
  const urgency = progress > 80 ? 1.5 : progress > 50 ? 1.2 : 1;
  return c.marketCapCredits * urgency + c.sharesSold * 10 + c.likesCount * 5;
}

export function collectionToBrowseRow(c: CreatorCollection): CollectionBrowseRow {
  return {
    id: c.id,
    title: c.title,
    subtitle: c.subtitle,
    coverImageUrl: c.coverImageUrl,
    creatorName: c.creatorName,
    creatorAvatar: c.creatorAvatar,
    status: c.status,
    sharesSold: c.sharesSold,
    sharesCap: c.sharesCap,
    marketCapCredits: c.marketCapCredits,
    currentMintPrice: mintPriceAt(c.sharesSold, c.sharesCap),
    graduationProgress: graduationProgress(c.sharesSold, c.sharesCap),
    fdvEstimate: fdvEstimate(c.sharesSold, c.sharesCap),
    tags: c.tags,
    createdAt: c.createdAt,
    hotScore: hotScore(c),
    likesCount: c.likesCount,
  };
}

export function collectionToMap(c: CreatorCollection): Record<string, unknown> {
  const labels = customizationLabels(c.customization);
  return {
    id: c.id,
    creatorId: c.creatorId,
    creatorName: c.creatorName,
    creatorAvatar: c.creatorAvatar,
    title: c.title,
    subtitle: c.subtitle,
    coverImageUrl: c.coverImageUrl,
    status: c.status,
    statusLabel: statusLabel(c.status),
    sharesSold: c.sharesSold,
    sharesCap: c.sharesCap,
    sharesLabel: `${c.sharesSold}/${c.sharesCap}`,
    marketCapCredits: c.marketCapCredits,
    marketCapLabel: formatCredits(c.marketCapCredits),
    creatorEarningsCredits: c.creatorEarningsCredits,
    creatorEarningsLabel: formatCredits(c.creatorEarningsCredits),
    currentMintPrice: mintPriceAt(c.sharesSold, c.sharesCap),
    currentMintPriceLabel: formatCredits(mintPriceAt(c.sharesSold, c.sharesCap)),
    graduationProgress: graduationProgress(c.sharesSold, c.sharesCap),
    fdvEstimate: fdvEstimate(c.sharesSold, c.sharesCap),
    totalRaiseIfSoldOut: totalRaiseIfSoldOut(c.sharesCap),
    creatorRoyaltyBps: c.creatorRoyaltyBps,
    creatorRoyaltyPercent: c.creatorRoyaltyBps / 100,
    customizationLabels: labels,
    tags: c.tags,
    likesCount: c.likesCount,
    graduatedAt: c.graduatedAt,
    createdAt: c.createdAt,
    curvePreview: curvePreview(c.sharesCap, 24),
  };
}

export function shareToMap(share: CreatorShare, collection?: CreatorCollection): Record<string, unknown> {
  return {
    id: share.id,
    collectionId: share.collectionId,
    collectionTitle: collection?.title ?? null,
    ownerId: share.ownerId,
    mintPrice: share.mintPrice,
    mintPriceLabel: formatCredits(share.mintPrice),
    sellQuote: share.soldBack ? null : shareSellQuote(share.mintPrice),
    sellQuoteLabel: share.soldBack ? null : formatCredits(shareSellQuote(share.mintPrice)),
    variantImageUrl: share.variantImageUrl,
    shareIndex: share.shareIndex,
    status: share.status,
    batchId: share.batchId,
    soldBack: share.soldBack,
    createdAt: share.createdAt,
  };
}

export function holderLeaderboard(
  shares: CreatorShare[],
  cap: number,
  limit = 10,
): HolderRow[] {
  const active = shares.filter((s) => !s.soldBack && s.status === "collected");
  const byOwner = new Map<string, CreatorShare[]>();
  for (const s of active) {
    const list = byOwner.get(s.ownerId) ?? [];
    list.push(s);
    byOwner.set(s.ownerId, list);
  }

  const rows: HolderRow[] = Array.from(byOwner.entries()).map(([ownerId, list]) => ({
    ownerId,
    shareCount: list.length,
    percentSupply: cap > 0 ? Math.round((list.length / cap) * 1000) / 10 : 0,
    topVariantUrl: list.find((s) => s.variantImageUrl)?.variantImageUrl ?? null,
    isKing: false,
  }));

  rows.sort((a, b) => b.shareCount - a.shareCount);
  if (rows.length > 0) rows[0].isKing = true;
  return rows.slice(0, limit);
}

export function recipeSummary(recipe: CreatorCollection["recipe"]): string[] {
  const lines: string[] = [];
  const bg = recipe.background as { description?: string } | undefined;
  if (bg?.description) lines.push(`Background: ${bg.description}`);
  const style = recipe.costume_visible_region_only as { description?: string } | undefined;
  if (style?.description) lines.push(`Style: ${style.description}`);
  const expr = recipe.facial_expression as { description?: string } | undefined;
  if (expr?.description) lines.push(`Expression: ${expr.description}`);
  return lines;
}

export { humanizeRecipeId };

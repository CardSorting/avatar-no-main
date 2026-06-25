/**
 * PUMP.fun-inspired constant-product bonding curve — credits only, no crypto.
 */

const VIRTUAL_TOKEN_BASE = Number(process.env.STUDIO_VIRTUAL_TOKEN_BASE ?? 1000);
const VIRTUAL_CREDIT_BASE = Number(process.env.STUDIO_VIRTUAL_CREDIT_BASE ?? 30);
const DEFAULT_SHARES_CAP = Number(process.env.STUDIO_SHARES_CAP ?? 100);
const CREATOR_ROYALTY_BPS = Number(process.env.STUDIO_CREATOR_ROYALTY_BPS ?? 7000);
const SELL_SPREAD_BPS = Number(process.env.STUDIO_SELL_SPREAD_BPS ?? 8500);
const LAUNCH_FEE = Number(process.env.STUDIO_LAUNCH_FEE ?? 5);

export function sharesCap(): number {
  return DEFAULT_SHARES_CAP;
}

export function creatorRoyaltyBps(): number {
  return CREATOR_ROYALTY_BPS;
}

export function launchFee(): number {
  return LAUNCH_FEE;
}

export function virtualTokenBase(cap = DEFAULT_SHARES_CAP): number {
  return VIRTUAL_TOKEN_BASE + cap;
}

export function virtualCreditBase(): number {
  return VIRTUAL_CREDIT_BASE;
}

interface CurveState {
  virtualTokens: number;
  virtualCredits: number;
}

function curveStateAt(sharesSold: number, cap = DEFAULT_SHARES_CAP): CurveState {
  let virtualTokens = virtualTokenBase(cap);
  let virtualCredits = virtualCreditBase();

  for (let i = 0; i < sharesSold; i++) {
    if (virtualTokens <= 1) break;
    const cost = (1 * virtualCredits) / (virtualTokens - 1);
    virtualCredits += cost;
    virtualTokens -= 1;
  }

  return { virtualTokens, virtualCredits };
}

export function mintPriceAt(sharesSold: number, cap = DEFAULT_SHARES_CAP): number {
  if (sharesSold >= cap) return Infinity;
  const { virtualTokens, virtualCredits } = curveStateAt(sharesSold, cap);
  if (virtualTokens <= 1) return Infinity;
  return Math.max(1, Math.ceil((1 * virtualCredits) / (virtualTokens - 1)));
}

/** Marginal sell quote at current active supply. */
export function sellPriceAt(sharesSold: number, cap = DEFAULT_SHARES_CAP): number {
  if (sharesSold <= 0) return 0;
  const { virtualTokens, virtualCredits } = curveStateAt(sharesSold, cap);
  const raw = Math.floor((1 * virtualCredits) / (virtualTokens + 1));
  return Math.max(1, Math.floor((raw * SELL_SPREAD_BPS) / 10_000));
}

/** Per-share sell quote: 85% of original mint price (friend.tech-style key economics). */
export function shareSellQuote(mintPrice: number): number {
  return Math.max(1, Math.floor((mintPrice * SELL_SPREAD_BPS) / 10_000));
}

export function creatorRoyaltyAmount(mintPrice: number): number {
  return Math.floor((mintPrice * CREATOR_ROYALTY_BPS) / 10_000);
}

export function platformFeeAmount(mintPrice: number): number {
  return mintPrice - creatorRoyaltyAmount(mintPrice);
}

export function totalRaiseIfSoldOut(cap = DEFAULT_SHARES_CAP): number {
  let total = 0;
  for (let i = 0; i < cap; i++) {
    total += mintPriceAt(i, cap);
  }
  return Math.ceil(total);
}

export function fdvEstimate(sharesSold: number, cap = DEFAULT_SHARES_CAP): number {
  const remaining = Math.max(0, cap - sharesSold);
  const price = mintPriceAt(sharesSold, cap);
  if (!Number.isFinite(price)) return 0;
  return Math.ceil(price * remaining);
}

export function graduationProgress(sharesSold: number, cap = DEFAULT_SHARES_CAP): number {
  if (cap <= 0) return 100;
  return Math.min(100, Math.round((sharesSold / cap) * 100));
}

export function isGraduated(sharesSold: number, cap = DEFAULT_SHARES_CAP): boolean {
  return sharesSold >= cap;
}

export function curvePreview(
  cap = DEFAULT_SHARES_CAP,
  maxPoints = 24,
): Array<{ share: number; mintPrice: number; sellPrice: number }> {
  const points = Math.min(maxPoints, cap);
  return Array.from({ length: points }, (_, i) => ({
    share: i + 1,
    mintPrice: mintPriceAt(i, cap),
    sellPrice: shareSellQuote(mintPriceAt(i, cap)),
  }));
}

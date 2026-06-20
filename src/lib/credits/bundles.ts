/**
 * Catalog of purchasable credit top-off bundles.
 * Port of legacy Elixir credit_bundles.ex.
 *
 * Bundles add a fixed number of ledger credits, capped by the user's credit
 * limit (same rule as refunds — see credits/index.ts purchaseCredits).
 */

import { BRAND } from "@/lib/branding";

export interface Bundle {
  id: string;
  name: string;
  description: string;
  credits: number;
  priceCents: number;
  currency: string;
  stripePriceId?: string;
}

const STRIPE_PRICE_ENV: Record<string, string> = {
  top_off_10k: "STRIPE_PRICE_TOP_OFF_10K",
  top_off_50k: "STRIPE_PRICE_TOP_OFF_50K",
  top_off_200k: "STRIPE_PRICE_TOP_OFF_200K",
};

const DEFAULT_BUNDLES: Omit<Bundle, "stripePriceId">[] = [
  {
    id: "top_off_10k",
    name: "10K Credit Top-Off",
    description: `Add 10,000 credits for ${BRAND.name} marketplace bids and forge pulls.`,
    credits: 10_000,
    priceCents: 499,
    currency: "usd",
  },
  {
    id: "top_off_50k",
    name: "50K Credit Top-Off",
    description: `Add 50,000 credits — best value for active ${BRAND.name} traders.`,
    credits: 50_000,
    priceCents: 1_999,
    currency: "usd",
  },
  {
    id: "top_off_200k",
    name: "200K Credit Top-Off",
    description: `Add 200,000 credits for power ${BRAND.name} collectors.`,
    credits: 200_000,
    priceCents: 6_999,
    currency: "usd",
  },
];

function resolveStripePriceId(id: string): string | undefined {
  const envKey = STRIPE_PRICE_ENV[id];
  const value = envKey ? process.env[envKey] : undefined;
  return value && value !== "" ? value : undefined;
}

/** Returns all configured bundles (CreditBundles.list/0). */
export function listBundles(): Bundle[] {
  return DEFAULT_BUNDLES.map((b) => {
    const stripePriceId = resolveStripePriceId(b.id);
    return stripePriceId ? { ...b, stripePriceId } : { ...b };
  });
}

/** Looks up a bundle by id (CreditBundles.get/1). */
export function getBundle(bundleId: string): Bundle | null {
  return listBundles().find((b) => b.id === bundleId) ?? null;
}

/** Public API shape (CreditBundles.to_public_map/1 — no internal fields). */
export function bundleToPublic(b: Bundle): Record<string, unknown> {
  return {
    id: b.id,
    name: b.name,
    description: b.description,
    credits: b.credits,
    priceCents: b.priceCents,
    currency: b.currency,
  };
}

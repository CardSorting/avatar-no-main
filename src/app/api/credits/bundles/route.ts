import { NextResponse } from "next/server";

/**
 * GET /api/credits/bundles
 * Port of AvatarBackendWeb.CreditsController.bundles/2 (public).
 * Mirrors the STRIPE_PRICE_TOP_OFF_* tiers documented in .env.example.
 * Stripe checkout itself (CreditsController.checkout) is a TODO — see
 * src/lib/credits/ledger.ts.
 */
export const dynamic = "force-dynamic";

const BUNDLES = [
  { id: "top_off_10k", credits: 10_000, label: "10,000 credits", priceUsd: 5 },
  { id: "top_off_50k", credits: 50_000, label: "50,000 credits", priceUsd: 20 },
  { id: "top_off_200k", credits: 200_000, label: "200,000 credits", priceUsd: 70 },
];

export async function GET() {
  return NextResponse.json({ bundles: BUNDLES });
}

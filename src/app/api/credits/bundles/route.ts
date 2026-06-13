import { NextResponse } from "next/server";
import { listBundles, bundleToPublic } from "@/lib/credits/bundles";
import { stripeConfigured } from "@/lib/payments/stripe";

/**
 * GET /api/credits/bundles
 * Port of AvatarBackendWeb.CreditsController.bundles/2 (public).
 * Returns the bundle catalog + whether Stripe checkout is configured.
 */
export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({
    bundles: listBundles().map(bundleToPublic),
    checkoutAvailable: stripeConfigured(),
  });
}

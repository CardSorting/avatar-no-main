import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/api/auth";
import { purchaseCredits, getLastPurchaseTime } from "@/lib/credits";
import { getBundle } from "@/lib/credits/bundles";
import { stripeConfigured, createCheckoutSession } from "@/lib/payments/stripe";
import { ensureHydrated, flushStores } from "@/lib/store";

/**
 * POST /api/credits/checkout
 * Port of AvatarBackendWeb.CreditsController.checkout/2 +
 * CreditPurchases.create_checkout/3.
 *
 * When Stripe is configured (STRIPE_SECRET_KEY), creates a real hosted Checkout
 * Session and returns its URL; credits are granted later by the webhook
 * (/api/internal/credits/stripe) on checkout.session.completed.
 *
 * When Stripe is NOT configured, falls back to dev direct-fulfillment through
 * the ledger so local testing of the credit flow works without payments.
 */
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const auth = await requireApiUser(req);
  if (!auth.ok) return auth.response;

  let body: { bundleId?: unknown; successUrl?: unknown; cancelUrl?: unknown };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  }
  const bundleId = String(body.bundleId ?? "");
  const bundle = getBundle(bundleId);
  if (!bundle) return NextResponse.json({ error: "Bundle not found" }, { status: 404 });

  // Enforce 24-hour purchase cooldown to pressure drip loop
  const lastPurchase = getLastPurchaseTime(auth.user.uid);
  const purchaseCooldownMs = Number(process.env.PURCHASE_COOLDOWN_SECONDS ?? 86400) * 1000;
  if (lastPurchase > 0 && Date.now() - lastPurchase < purchaseCooldownMs) {
    return NextResponse.json(
      { error: "Instant Refill limit reached. You can only purchase 1 pack every 24 hours." },
      { status: 429 }
    );
  }

  // Real Stripe Checkout.
  if (stripeConfigured()) {
    const session = await createCheckoutSession(auth.user.uid, bundle, {
      successUrl: typeof body.successUrl === "string" ? body.successUrl : undefined,
      cancelUrl: typeof body.cancelUrl === "string" ? body.cancelUrl : undefined,
    });
    if (!session.ok) {
      const status = session.error === "payments_unavailable" ? 503 : 502;
      return NextResponse.json(
        { error: session.error === "payments_unavailable" ? "Credit purchases are not configured" : "Could not start checkout" },
        { status },
      );
    }
    return NextResponse.json({ checkoutUrl: session.checkoutUrl, sessionId: session.sessionId });
  }

  // Dev fallback: fulfill directly through the ledger (no real payment).
  const purchaseId = `dev_${auth.user.uid}_${Date.now()}`;
  await ensureHydrated();
  const result = purchaseCredits(auth.user.uid, bundle.credits, purchaseId, { bundleId });
  await flushStores();
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 });
  return NextResponse.json({ mode: "dev_direct_fulfillment", ...result.value });
}

import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/api/auth";
import { purchaseCredits } from "@/lib/credits";
import { ensureHydrated, flushStores } from "@/lib/store";

/**
 * POST /api/credits/checkout
 * Port of AvatarBackendWeb.CreditsController.checkout/2 (authenticated).
 *
 * STATUS: dev/local fulfillment. The Elixir app creates a Stripe Checkout
 * session and credits the wallet only after the `checkout.session.completed`
 * webhook (CreditsController.stripe_webhook + Payments.Stripe). Stripe is not
 * wired in this port yet, so when STRIPE_SECRET_KEY is unset we fulfill the
 * purchase directly through the ledger (purchaseCredits) for local testing.
 * The bundle -> credit mapping mirrors STRIPE_PRICE_TOP_OFF_* in .env.example.
 *
 * TODO: create a real Stripe Checkout session + verify the webhook signature
 * before crediting in production.
 */
export const dynamic = "force-dynamic";

const BUNDLES: Record<string, number> = {
  top_off_10k: 10_000,
  top_off_50k: 50_000,
  top_off_200k: 200_000,
};

export async function POST(req: Request) {
  const auth = await requireApiUser(req);
  if (!auth.ok) return auth.response;

  let body: { bundleId?: unknown };
  try {
    body = (await req.json()) as { bundleId?: unknown };
  } catch {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  }
  const bundleId = String(body.bundleId ?? "");
  const credits = BUNDLES[bundleId];
  if (!credits) return NextResponse.json({ error: "unknown_bundle" }, { status: 400 });

  if (process.env.STRIPE_SECRET_KEY) {
    // Stripe configured but not yet ported — do not silently grant credits.
    return NextResponse.json(
      { error: "stripe_checkout_not_implemented", note: "Stripe Checkout port pending." },
      { status: 501 },
    );
  }

  // Dev fulfillment: idempotent on a generated purchase id per request.
  const purchaseId = `dev_${auth.user.uid}_${Date.now()}`;
  await ensureHydrated();
  const result = purchaseCredits(auth.user.uid, credits, purchaseId, { bundleId });
  await flushStores();
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 });
  return NextResponse.json({ mode: "dev_direct_fulfillment", ...result.value });
}

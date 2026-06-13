import { NextResponse } from "next/server";
import { handleWebhook } from "@/lib/payments/stripe";
import { ensureHydrated, flushStores } from "@/lib/store";

/**
 * POST /api/internal/credits/stripe
 * Port of AvatarBackendWeb.CreditsController.stripe_webhook/2.
 *
 * Stripe calls this on checkout.session.completed. We verify the
 * `Stripe-Signature` HMAC header against STRIPE_WEBHOOK_SECRET using the RAW
 * request body, then fulfill the purchase onto the ledger (idempotent on the
 * Stripe session id). Unauthenticated by design — the signature IS the auth.
 */
export const dynamic = "force-dynamic";

const STATUS: Record<string, number> = {
  payments_unavailable: 503,
  invalid_signature: 400,
  invalid_payload: 400,
  invalid_session: 400,
  payment_not_completed: 400,
  credit_limit_reached: 409,
  fulfillment_failed: 400,
};

export async function POST(req: Request) {
  // Raw body is required for signature verification — do not parse first.
  const rawBody = await req.text();
  const signature = req.headers.get("stripe-signature");

  await ensureHydrated();
  const result = handleWebhook(rawBody, signature);
  await flushStores();

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: STATUS[result.error] ?? 400 });
  }
  if (result.ignored) {
    return NextResponse.json({ ok: true, ignored: true });
  }
  return NextResponse.json({
    ok: true,
    creditsAdded: result.creditsAdded,
    creditsRemaining: result.creditsRemaining,
    creditsLimit: result.creditsLimit,
    bundle: result.bundle,
  });
}

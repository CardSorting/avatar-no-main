import crypto from "node:crypto";
import { type Bundle, getBundle, bundleToPublic } from "../credits/bundles";
import { purchaseCredits } from "../credits";

/**
 * Minimal Stripe Checkout + webhook helpers (raw HTTPS, no SDK dependency).
 * Port of backend/lib/avatar_backend/payments/stripe.ex.
 *
 * - createCheckoutSession: POST form-encoded to /v1/checkout/sessions, returns
 *   the hosted checkout URL + session id.
 * - handleWebhook: verifies the `Stripe-Signature` HMAC-SHA256 header (with a
 *   timestamp tolerance) and fulfills `checkout.session.completed` events by
 *   crediting the ledger (idempotent on the session id).
 */

const CHECKOUT_URL = "https://api.stripe.com/v1/checkout/sessions";
const WEBHOOK_TOLERANCE_SECONDS = Number(process.env.STRIPE_WEBHOOK_TOLERANCE_SECONDS ?? 300);

function secretKey(): string | null {
  const v = process.env.STRIPE_SECRET_KEY;
  return v && v !== "" ? v : null;
}

function webhookSecret(): string | null {
  const v = process.env.STRIPE_WEBHOOK_SECRET;
  return v && v !== "" ? v : null;
}

export function stripeConfigured(): boolean {
  return secretKey() !== null;
}

function successUrl(override?: string): string {
  return (
    override ||
    process.env.STRIPE_CHECKOUT_SUCCESS_URL ||
    "http://localhost:3000/billing/success?credits=purchased"
  );
}

function cancelUrl(override?: string): string {
  return (
    override ||
    process.env.STRIPE_CHECKOUT_CANCEL_URL ||
    "http://localhost:3000/billing/cancel?credits=cancelled"
  );
}

/** Line-item fields: a configured Stripe price id, or inline price_data. */
function lineItemFields(bundle: Bundle): Array<[string, string]> {
  if (bundle.stripePriceId) {
    return [
      ["line_items[0][quantity]", "1"],
      ["line_items[0][price]", bundle.stripePriceId],
    ];
  }
  return [
    ["line_items[0][quantity]", "1"],
    ["line_items[0][price_data][currency]", bundle.currency],
    ["line_items[0][price_data][unit_amount]", String(bundle.priceCents)],
    ["line_items[0][price_data][product_data][name]", bundle.name],
    ["line_items[0][price_data][product_data][description]", bundle.description],
  ];
}

function formEncode(fields: Array<[string, string]>): string {
  return fields
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
    .join("&");
}

export type CheckoutResult =
  | { ok: true; checkoutUrl: string; sessionId: string }
  | { ok: false; error: "payments_unavailable" | "checkout_failed" };

/** Creates a one-time Checkout Session (Stripe.create_checkout_session/3). */
export async function createCheckoutSession(
  uid: string,
  bundle: Bundle,
  opts: { successUrl?: string; cancelUrl?: string } = {},
): Promise<CheckoutResult> {
  const secret = secretKey();
  if (!secret) return { ok: false, error: "payments_unavailable" };

  const body = formEncode([
    ["mode", "payment"],
    ["success_url", successUrl(opts.successUrl)],
    ["cancel_url", cancelUrl(opts.cancelUrl)],
    ["client_reference_id", uid],
    ["metadata[uid]", uid],
    ["metadata[bundle_id]", bundle.id],
    ...lineItemFields(bundle),
  ]);

  let res: Response;
  try {
    res = await fetch(CHECKOUT_URL, {
      method: "POST",
      headers: {
        authorization: `Bearer ${secret}`,
        "content-type": "application/x-www-form-urlencoded",
      },
      body,
    });
  } catch {
    return { ok: false, error: "checkout_failed" };
  }

  const data = (await res.json().catch(() => null)) as
    | { id?: string; url?: string; error?: unknown }
    | null;
  if (res.ok && data?.id && data?.url) {
    return { ok: true, checkoutUrl: data.url, sessionId: data.id };
  }
  return { ok: false, error: "checkout_failed" };
}

// ---- webhook signature verification (Stripe.verify_signature/3) ----

function parseSignatureHeader(header: string): { timestamp: string; signatures: string[] } | null {
  const parts = header.split(",").map((p) => p.trim()).filter(Boolean);
  let timestamp: string | null = null;
  const signatures: string[] = [];
  for (const part of parts) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const key = part.slice(0, idx);
    const value = part.slice(idx + 1);
    if (key === "t") timestamp = value;
    else if (key === "v1") signatures.push(value);
  }
  if (!timestamp || signatures.length === 0) return null;
  return { timestamp, signatures };
}

function freshTimestamp(timestamp: string): boolean {
  const unix = Number.parseInt(timestamp, 10);
  if (Number.isNaN(unix)) return false;
  return Math.abs(Math.floor(Date.now() / 1000) - unix) <= WEBHOOK_TOLERANCE_SECONDS;
}

function computeSignature(secret: string, timestamp: string, payload: string): string {
  return crypto.createHmac("sha256", secret).update(`${timestamp}.${payload}`).digest("hex");
}

function secureCompare(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
}

function verifySignature(payload: string, header: string | null, secret: string): boolean {
  if (!header) return false;
  const parsed = parseSignatureHeader(header);
  if (!parsed) return false;
  if (!freshTimestamp(parsed.timestamp)) return false;
  const expected = computeSignature(secret, parsed.timestamp, payload);
  return parsed.signatures.some((sig) => secureCompare(sig, expected));
}

export type WebhookResult =
  | { ok: true; ignored: true; type: string }
  | {
      ok: true;
      ignored: false;
      creditsAdded: number;
      creditsRemaining: number;
      creditsLimit: number;
      bundle: Record<string, unknown>;
    }
  | {
      ok: false;
      error:
        | "payments_unavailable"
        | "invalid_signature"
        | "invalid_payload"
        | "invalid_session"
        | "payment_not_completed"
        | "credit_limit_reached"
        | "fulfillment_failed";
    };

interface CheckoutSession {
  id?: string;
  client_reference_id?: string;
  payment_status?: string;
  metadata?: { uid?: string; bundle_id?: string };
}

/** Verifies + fulfills a Stripe webhook (Stripe.handle_webhook/2). */
export function handleWebhook(rawBody: string, signatureHeader: string | null): WebhookResult {
  const secret = webhookSecret();
  if (!secret) return { ok: false, error: "payments_unavailable" };
  if (!verifySignature(rawBody, signatureHeader, secret)) {
    return { ok: false, error: "invalid_signature" };
  }

  let event: { type?: string; data?: { object?: CheckoutSession } };
  try {
    event = JSON.parse(rawBody) as typeof event;
  } catch {
    return { ok: false, error: "invalid_payload" };
  }

  if (event.type !== "checkout.session.completed") {
    return { ok: true, ignored: true, type: event.type ?? "unknown" };
  }

  const session = event.data?.object;
  if (!session) return { ok: false, error: "invalid_session" };

  const uid = session.client_reference_id || session.metadata?.uid;
  const bundleId = session.metadata?.bundle_id;
  const purchaseId = session.id;
  if (!uid || !bundleId || !purchaseId) return { ok: false, error: "invalid_session" };
  if (!["paid", "no_payment_required"].includes(session.payment_status ?? "")) {
    return { ok: false, error: "payment_not_completed" };
  }

  const bundle = getBundle(bundleId);
  if (!bundle) return { ok: false, error: "invalid_session" };

  // Fulfill onto the ledger (idempotent on the Stripe session id).
  const result = purchaseCredits(uid, bundle.credits, purchaseId, { bundleId });
  if (!result.ok) {
    if (result.error === "credit_limit_reached") return { ok: false, error: "credit_limit_reached" };
    return { ok: false, error: "fulfillment_failed" };
  }

  return {
    ok: true,
    ignored: false,
    creditsAdded: result.value.creditsAdded,
    creditsRemaining: result.value.creditsRemaining,
    creditsLimit: result.value.creditsLimit,
    bundle: bundleToPublic(bundle),
  };
}

// Exported for tests.
export const __test = { computeSignature };

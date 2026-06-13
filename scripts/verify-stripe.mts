/**
 * Verifies the Stripe checkout/webhook port (no network, no real Stripe).
 * Exercises: bundle catalog, HMAC-SHA256 signature verification (valid /
 * tampered / stale / missing), and idempotent fulfillment onto the ledger.
 *
 * Run: npx tsx scripts/verify-stripe.mts
 */
import os from "node:os";
import path from "node:path";
import fs from "node:fs";
import crypto from "node:crypto";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "galx-stripe-"));
process.env.GACHA_DATA_DIR = tmp;
process.env.LEDGER_DATA_DIR = tmp;
const TEST_WEBHOOK_SECRET = "test_wh_secret_value";
process.env.STRIPE_WEBHOOK_SECRET = TEST_WEBHOOK_SECRET;
process.env.INITIAL_CREDITS = "500"; // small first-touch grant
process.env.CREDITS_LIMIT = "1000000"; // high limit so the top-off has headroom

const bundles = await import("../src/lib/credits/bundles.ts");
const stripe = await import("../src/lib/payments/stripe.ts");
const credits = await import("../src/lib/credits/index.ts");

function assert(cond: boolean, msg: string) {
  if (!cond) {
    console.error("FAIL:", msg);
    process.exit(1);
  }
  console.log("ok  -", msg);
}

// --- bundle catalog ---
const all = bundles.listBundles();
assert(all.length === 3, "three default bundles");
const b10k = bundles.getBundle("top_off_10k");
assert(b10k?.credits === 10_000 && b10k?.priceCents === 499, "10k bundle has correct credits/price");
assert(bundles.getBundle("nope") === null, "unknown bundle returns null");
const pub = bundles.bundleToPublic(b10k!);
assert(!("stripePriceId" in pub), "public map omits internal fields");

// --- signature helpers ---
const UID = "stripe_user_1";

function signedHeader(payload: string, ts: number): string {
  const sig = crypto.createHmac("sha256", TEST_WEBHOOK_SECRET).update(`${ts}.${payload}`).digest("hex");
  return `t=${ts},v1=${sig}`;
}

function checkoutEvent(sessionId: string): string {
  return JSON.stringify({
    type: "checkout.session.completed",
    data: {
      object: {
        id: sessionId,
        client_reference_id: UID,
        payment_status: "paid",
        metadata: { uid: UID, bundle_id: "top_off_10k" },
      },
    },
  });
}

const now = Math.floor(Date.now() / 1000);

// 1. Valid signature + fulfillment
{
  const payload = checkoutEvent("cs_test_AAA");
  const res = stripe.handleWebhook(payload, signedHeader(payload, now));
  assert(res.ok && !res.ignored, "valid webhook accepted");
  if (res.ok && !res.ignored) {
    assert(res.creditsAdded === 10_000, "10,000 credits fulfilled");
    assert(res.creditsRemaining === 10_500, "balance reflects 500 grant + 10k top-off");
  }
  assert(credits.getUserCredits(UID).creditsRemaining === 10_500, "ledger balance updated");
}

// 2. Idempotent replay (same session id → no double credit)
{
  const payload = checkoutEvent("cs_test_AAA");
  const res = stripe.handleWebhook(payload, signedHeader(payload, now));
  assert(res.ok, "replay still ok");
  assert(credits.getUserCredits(UID).creditsRemaining === 10_500, "replay did not double-credit (idempotent)");
}

// 3. Tampered payload → invalid signature
{
  const payload = checkoutEvent("cs_test_BBB");
  const header = signedHeader(payload, now);
  const tampered = payload.replace("top_off_10k", "top_off_200k");
  const res = stripe.handleWebhook(tampered, header);
  assert(!res.ok && res.error === "invalid_signature", "tampered payload rejected");
}

// 4. Stale timestamp → invalid signature
{
  const payload = checkoutEvent("cs_test_CCC");
  const res = stripe.handleWebhook(payload, signedHeader(payload, now - 10_000));
  assert(!res.ok && res.error === "invalid_signature", "stale timestamp rejected");
}

// 5. Missing signature header → invalid signature
{
  const payload = checkoutEvent("cs_test_DDD");
  const res = stripe.handleWebhook(payload, null);
  assert(!res.ok && res.error === "invalid_signature", "missing signature rejected");
}

// 6. Unrelated event type → ignored
{
  const payload = JSON.stringify({ type: "payment_intent.created", data: { object: {} } });
  const res = stripe.handleWebhook(payload, signedHeader(payload, now));
  assert(res.ok && res.ignored, "unrelated event ignored");
}

// 7. payment_status not paid → rejected
{
  const payload = JSON.stringify({
    type: "checkout.session.completed",
    data: {
      object: {
        id: "cs_test_EEE",
        client_reference_id: UID,
        payment_status: "unpaid",
        metadata: { uid: UID, bundle_id: "top_off_10k" },
      },
    },
  });
  const res = stripe.handleWebhook(payload, signedHeader(payload, now));
  assert(!res.ok && res.error === "payment_not_completed", "unpaid session rejected");
}

// 8. stripeConfigured reflects env
{
  assert(stripe.stripeConfigured() === false, "stripe checkout disabled without secret key");
  process.env.STRIPE_SECRET_KEY = "test_sk_value";
  assert(stripe.stripeConfigured() === true, "stripe checkout enabled with secret key");
  delete process.env.STRIPE_SECRET_KEY;
}

console.log("\nALL STRIPE CHECKS PASSED — temp dir:", tmp);
fs.rmSync(tmp, { recursive: true, force: true });

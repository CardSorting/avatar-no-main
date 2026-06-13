import crypto from "node:crypto";
import { record, balance, getEntry, listEntries } from "./journal";
import { userAccount, ISSUANCE, REVENUE } from "./accounts";

/**
 * Credit operations backed by the cryptographic ledger.
 * Port of backend/lib/avatar_backend/ledger_credits.ex.
 *
 * User balances are liability accounts. Spending moves credits user -> revenue;
 * refunds reverse that; grants/purchases mint from issuance. Each user gets a
 * one-time initial grant on first touch (ensure_account).
 */

const INITIAL_CREDITS = Number(process.env.INITIAL_CREDITS ?? 1_000_000);
const CREDIT_LIMIT = Number(process.env.CREDITS_LIMIT ?? 1_000_000);
const SUBSCRIPTION_TIER = process.env.AVATAR_SUBSCRIPTION_TIER ?? "studio";

export interface UserCredits {
  creditsRemaining: number;
  creditsLimit: number;
  tier: string;
  updateTime: string | null;
}

export type CreditResult<T> = { ok: true; value: T } | { ok: false; error: string };

function grantTxId(uid: string): string {
  return `grant:${uid}`;
}

/** Idempotently grants the initial balance the first time a user is seen. */
function ensureAccount(uid: string): CreditResult<void> {
  const txId = grantTxId(uid);
  if (getEntry(txId)) return { ok: true, value: undefined };
  if (INITIAL_CREDITS <= 0) return { ok: false, error: "invalid_amount" };

  const res = record(
    txId,
    "grant",
    [
      { account: ISSUANCE, amount: -INITIAL_CREDITS },
      { account: userAccount(uid), amount: INITIAL_CREDITS },
    ],
    { uid, tier: SUBSCRIPTION_TIER, creditsLimit: CREDIT_LIMIT },
  );
  return res.ok ? { ok: true, value: undefined } : { ok: false, error: res.error };
}

function latestUpdateTime(account: string): string | null {
  const entries = listEntries({ account, limit: 1 });
  const last = entries[entries.length - 1];
  return last?.timestamp ?? null;
}

/** Returns the user's credit summary (Credits.get_user_credits/2). */
export function getUserCredits(uid: string): UserCredits {
  ensureAccount(uid);
  const account = userAccount(uid);
  return {
    creditsRemaining: balance(account),
    creditsLimit: CREDIT_LIMIT,
    tier: SUBSCRIPTION_TIER,
    updateTime: latestUpdateTime(account),
  };
}

function spendTxId(requestId: string | null, uid: string, cost: number, action: string | null): string {
  if (requestId) return `spend:${requestId}`;
  const fingerprint = crypto
    .createHash("sha256")
    .update(JSON.stringify({ uid, cost, action }))
    .digest("hex");
  return `spend:${fingerprint}:${Date.now()}_${Math.random().toString(36).slice(2)}`;
}

/**
 * Spends credits (Credits.spend_credits/6). Moves cost from the user to revenue.
 * Returns the new balance, or an error (insufficient_credits / invalid_amount).
 */
export function spendCredits(
  uid: string,
  cost: number,
  opts: { model?: string | null; requestId?: string | null; action?: string | null } = {},
): CreditResult<{ creditsRemaining: number; previousCredits: number }> {
  if (!Number.isInteger(cost) || cost < 0) return { ok: false, error: "invalid_amount" };
  const ensured = ensureAccount(uid);
  if (!ensured.ok) return ensured;

  const account = userAccount(uid);
  if (cost === 0) {
    const cur = balance(account);
    return { ok: true, value: { creditsRemaining: cur, previousCredits: cur } };
  }

  const txId = spendTxId(opts.requestId ?? null, uid, cost, opts.action ?? null);
  const res = record(
    txId,
    "spend",
    [
      { account, amount: -cost },
      { account: REVENUE, amount: cost },
    ],
    { uid, model: opts.model, action: opts.action, requestId: opts.requestId, cost },
  );
  if (!res.ok) return { ok: false, error: res.error };
  const remaining = balance(account);
  return { ok: true, value: { creditsRemaining: remaining, previousCredits: remaining + cost } };
}

function refundTxId(requestId: string | null, uid: string, amount: number): string {
  if (requestId) return `refund:${requestId}`;
  const fingerprint = crypto.createHash("sha256").update(JSON.stringify({ uid, amount })).digest("hex");
  return `refund:${fingerprint}:${Date.now()}_${Math.random().toString(36).slice(2)}`;
}

/**
 * Refunds credits (Credits.refund_credits/4). Reverses a spend (revenue -> user),
 * capped so the balance never exceeds the credit limit.
 */
export function refundCredits(
  uid: string,
  amount: number,
  requestId: string | null = null,
): CreditResult<number> {
  if (!Number.isInteger(amount) || amount < 0) return { ok: false, error: "invalid_amount" };
  if (amount === 0) return { ok: true, value: balance(userAccount(uid)) };
  const ensured = ensureAccount(uid);
  if (!ensured.ok) return ensured;

  const account = userAccount(uid);
  const current = balance(account);
  const refundable = Math.min(CREDIT_LIMIT - current, amount);
  if (refundable <= 0) return { ok: true, value: current };

  const res = record(
    refundTxId(requestId, uid, refundable),
    "refund",
    [
      { account: REVENUE, amount: -refundable },
      { account, amount: refundable },
    ],
    { uid, amount: refundable, requestId, creditsLimit: CREDIT_LIMIT },
  );
  if (!res.ok) return { ok: false, error: res.error };
  return { ok: true, value: balance(account) };
}

/**
 * Records a credit purchase (Credits.purchase_credits/4). Mints from issuance to
 * the user, idempotent on purchaseId, capped at the credit limit.
 */
export function purchaseCredits(
  uid: string,
  amount: number,
  purchaseId: string,
  opts: { bundleId?: string } = {},
): CreditResult<{ creditsAdded: number; creditsRemaining: number; creditsLimit: number }> {
  if (!Number.isInteger(amount) || amount <= 0) return { ok: false, error: "invalid_amount" };
  if (!purchaseId) return { ok: false, error: "invalid_purchase_id" };
  const ensured = ensureAccount(uid);
  if (!ensured.ok) return ensured;

  const account = userAccount(uid);
  const txId = `purchase:${purchaseId}`;

  const existing = getEntry(txId);
  if (existing) {
    return {
      ok: true,
      value: { creditsAdded: 0, creditsRemaining: balance(account), creditsLimit: CREDIT_LIMIT },
    };
  }

  const current = balance(account);
  const purchasable = Math.min(CREDIT_LIMIT - current, amount);
  if (purchasable <= 0) return { ok: false, error: "credit_limit_reached" };

  const res = record(
    txId,
    "purchase",
    [
      { account: ISSUANCE, amount: -purchasable },
      { account, amount: purchasable },
    ],
    { uid, amount: purchasable, requestedAmount: amount, purchaseId, bundleId: opts.bundleId, creditsLimit: CREDIT_LIMIT },
  );
  if (!res.ok) return { ok: false, error: res.error };
  return {
    ok: true,
    value: { creditsAdded: purchasable, creditsRemaining: balance(account), creditsLimit: CREDIT_LIMIT },
  };
}

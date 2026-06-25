import crypto from "node:crypto";
import { record, balance, getEntry, listEntries } from "./journal";
import { userAccount, ISSUANCE, REVENUE } from "./accounts";

/**
 * Credit operations backed by the cryptographic ledger.
 * Port of legacy Elixir ledger_credits.ex.
 *
 * User balances are liability accounts. Spending moves credits user -> revenue;
 * refunds reverse that; grants/purchases mint from issuance. Each user gets a
 * one-time initial grant on first touch (ensure_account).
 */

const INITIAL_CREDITS = Number(process.env.INITIAL_CREDITS ?? 30);
const CREDIT_LIMIT = Number(process.env.CREDITS_LIMIT ?? 1_000_000);
const SUBSCRIPTION_TIER = process.env.AVATAR_SUBSCRIPTION_TIER ?? "studio";

export interface UserCredits {
  creditsRemaining: number;
  creditsLimit: number;
  tier: string;
  updateTime: string | null;
  lastDripTime: number;
  nextDripTime: number;
  dripAmount: number;
  dripCap: number;
  dripIntervalSeconds: number;
  isDripAvailable: boolean;
  lastPurchaseTime: number;
  nextPurchaseTime: number;
  isPurchaseAvailable: boolean;
  history: Array<{ id: string; type: string; amount: number; timestamp: string }>;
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

export function getLastPurchaseTime(uid: string): number {
  const account = userAccount(uid);
  const entries = listEntries({ account });
  for (let i = entries.length - 1; i >= 0; i--) {
    const entry = entries[i];
    if (entry.type === "purchase") {
      return new Date(entry.timestamp).getTime();
    }
  }
  return 0;
}

export function getLastDripTime(uid: string): number {
  const account = userAccount(uid);
  const entries = listEntries({ account });
  for (let i = entries.length - 1; i >= 0; i--) {
    const entry = entries[i];
    if (entry.type === "drip") {
      return new Date(entry.timestamp).getTime();
    }
  }
  return 0;
}

/** Returns the user's credit summary (Credits.get_user_credits/2). */
export function getUserCredits(uid: string): UserCredits {
  ensureAccount(uid);
  const account = userAccount(uid);
  const currentBalance = balance(account);
  const lastDripTime = getLastDripTime(uid);
  const dripIntervalSeconds = Number(process.env.DRIP_INTERVAL_SECONDS ?? 14400);
  const nextDripTime = lastDripTime === 0 ? 0 : lastDripTime + dripIntervalSeconds * 1000;
  const dripCap = Number(process.env.DRIP_CAP ?? 50);
  const dripAmount = Number(process.env.DRIP_AMOUNT ?? 20);
  const isDripAvailable = currentBalance < dripCap && (lastDripTime === 0 || Date.now() >= nextDripTime);

  const lastPurchaseTime = getLastPurchaseTime(uid);
  const purchaseCooldownMs = Number(process.env.PURCHASE_COOLDOWN_SECONDS ?? 86400) * 1000;
  const nextPurchaseTime = lastPurchaseTime === 0 ? 0 : lastPurchaseTime + purchaseCooldownMs;
  const isPurchaseAvailable = lastPurchaseTime === 0 || Date.now() >= nextPurchaseTime;

  // Query the last 3 claims/purchases for the audit history log
  const history = listEntries({ account })
    .filter((e) => e.type === "drip" || e.type === "purchase")
    .slice(-3)
    .reverse()
    .map((e) => {
      const userPosting = e.postings.find((p) => p.account === account);
      return {
        id: e.txId,
        type: e.type,
        amount: userPosting ? userPosting.amount : 0,
        timestamp: e.timestamp,
      };
    });

  return {
    creditsRemaining: currentBalance,
    creditsLimit: CREDIT_LIMIT,
    tier: SUBSCRIPTION_TIER,
    updateTime: latestUpdateTime(account),
    lastDripTime,
    nextDripTime,
    dripAmount,
    dripCap,
    dripIntervalSeconds,
    isDripAvailable,
    lastPurchaseTime,
    nextPurchaseTime,
    isPurchaseAvailable,
    history,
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
  const lastPurchase = getLastPurchaseTime(uid);
  const purchaseCooldownMs = Number(process.env.PURCHASE_COOLDOWN_SECONDS ?? 86400) * 1000;
  if (lastPurchase > 0 && Date.now() - lastPurchase < purchaseCooldownMs) {
    return { ok: false, error: "purchase_cooldown_active" };
  }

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

/**
 * Claims free drip credits if the user is below the cap and the cooldown has passed.
 * Mints from issuance to the user account.
 */
/**
 * Pays credits from the revenue pool to a user (e.g. creator royalties).
 * Does not mint — transfers already-spent credits from sys:revenue.
 */
export function payoutFromRevenue(
  toUid: string,
  amount: number,
  opts: { txId: string; reason: string; collectionId?: string },
): CreditResult<number> {
  if (!Number.isInteger(amount) || amount <= 0) return { ok: false, error: "invalid_amount" };
  const ensured = ensureAccount(toUid);
  if (!ensured.ok) return ensured;

  const toAccount = userAccount(toUid);
  const existing = getEntry(opts.txId);
  if (existing) return { ok: true, value: balance(toAccount) };

  const res = record(
    opts.txId,
    "payout",
    [
      { account: REVENUE, amount: -amount },
      { account: toAccount, amount },
    ],
    { uid: toUid, reason: opts.reason, collectionId: opts.collectionId, amount },
  );
  if (!res.ok) return { ok: false, error: res.error };
  return { ok: true, value: balance(toAccount) };
}

/**
 * Collects credits from a user back to revenue (e.g. royalty clawback on sell-back).
 * Capped at the user's current balance. Idempotent on txId.
 */
export function collectFromUser(
  fromUid: string,
  amount: number,
  opts: { txId: string; reason: string; collectionId?: string },
): CreditResult<number> {
  if (!Number.isInteger(amount) || amount <= 0) return { ok: false, error: "invalid_amount" };
  const ensured = ensureAccount(fromUid);
  if (!ensured.ok) return ensured;

  const fromAccount = userAccount(fromUid);
  const existing = getEntry(opts.txId);
  if (existing) return { ok: true, value: balance(fromAccount) };

  const current = balance(fromAccount);
  const collectible = Math.min(current, amount);
  if (collectible <= 0) return { ok: true, value: current };

  const res = record(
    opts.txId,
    "collect",
    [
      { account: fromAccount, amount: -collectible },
      { account: REVENUE, amount: collectible },
    ],
    { uid: fromUid, reason: opts.reason, collectionId: opts.collectionId, amount: collectible },
  );
  if (!res.ok) return { ok: false, error: res.error };
  return { ok: true, value: balance(fromAccount) };
}

export function claimDrip(uid: string): CreditResult<{ creditsAdded: number; creditsRemaining: number }> {
  const account = userAccount(uid);
  const current = balance(account);
  const dripCap = Number(process.env.DRIP_CAP ?? 50);

  if (current >= dripCap) {
    return { ok: false, error: "tank_full" };
  }

  const lastDripTime = getLastDripTime(uid);
  const now = Date.now();
  const dripIntervalMs = Number(process.env.DRIP_INTERVAL_SECONDS ?? 14400) * 1000;

  if (lastDripTime > 0 && now - lastDripTime < dripIntervalMs) {
    return { ok: false, error: "drip_on_cooldown" };
  }

  const dripAmount = Number(process.env.DRIP_AMOUNT ?? 20);
  const amountToGrant = Math.min(dripAmount, dripCap - current);

  if (amountToGrant <= 0) {
    return { ok: false, error: "tank_full" };
  }

  const txId = `drip:${uid}:${now}`;
  const res = record(
    txId,
    "drip",
    [
      { account: ISSUANCE, amount: -amountToGrant },
      { account, amount: amountToGrant },
    ],
    { uid, type: "drip", amount: amountToGrant },
  );

  if (!res.ok) return { ok: false, error: res.error };
  return {
    ok: true,
    value: {
      creditsAdded: amountToGrant,
      creditsRemaining: balance(account),
    },
  };
}

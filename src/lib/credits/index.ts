import crypto from "node:crypto";
import { record, balance, getEntry, listEntries } from "./journal";
import { userAccount, ISSUANCE, REVENUE } from "./accounts";

/**
 * Credit operations backed by the cryptographic ledger.
 * Port of legacy Elixir ledger_credits.ex.
 *
 * User balances are liability accounts. Spending moves credits user -> revenue;
 * refunds reverse that; grants and timed drip claims mint from issuance. Each
 * user gets a one-time initial grant on first touch (ensure_account).
 */

function positiveIntegerEnv(name: string, fallback: number): number {
  const value = Number(process.env[name] ?? fallback);
  return Number.isSafeInteger(value) && value > 0 ? value : fallback;
}

const INITIAL_CREDITS = positiveIntegerEnv("INITIAL_CREDITS", 30);
const CREDIT_LIMIT = positiveIntegerEnv("CREDITS_LIMIT", 1_000_000);
const DRIP_INTERVAL_SECONDS = positiveIntegerEnv("DRIP_INTERVAL_SECONDS", 18_000);
const DRIP_CAP = positiveIntegerEnv("DRIP_CAP", 50);
const DRIP_AMOUNT = positiveIntegerEnv("DRIP_AMOUNT", 20);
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
  recentActivity: Array<{
    id: string;
    type: string;
    label: string;
    amount: number;
    timestamp: string;
  }>;
  serverTime: number;
}

export type CreditResult<T> = { ok: true; value: T } | { ok: false; error: string };

function grantTxId(uid: string): string {
  return `grant:${uid}`;
}

/** Idempotently grants the initial balance the first time a user is seen. */
export function ensureUserCredits(uid: string): CreditResult<void> {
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

function activityLabel(type: string, amount: number, metadata: Record<string, unknown>): string {
  if (type === "grant") return "Welcome credits";
  if (type === "drip") return "Free refill";
  if (type === "refund") return "Credit returned";
  if (type === "marketplace_bid") return amount > 0 ? "Outbid return" : "Auction escrow";
  if (type === "marketplace_sale") return "Marketplace proceeds";
  if (type === "payout") {
    if (metadata.reason === "studio_mint_royalty") return "Creator royalty";
    if (metadata.reason === "studio_share_sell_back") return "Studio sell-back";
    return "Credit payout";
  }
  if (type === "collect") {
    return metadata.reason === "studio_sell_royalty_clawback"
      ? "Sell-back royalty adjustment"
      : "Royalty adjustment";
  }
  if (type === "purchase") return "Legacy credit grant";
  if (type === "spend") {
    const action = String(metadata.action ?? "");
    const labels: Record<string, string> = {
      forge_pull: "Forge pull",
      generate: "Avatar generation",
      edit: "Avatar edit",
      studio_headshot: "Studio headshot",
      studio_customize: "Studio customization",
      studio_launch: "Collection launch",
      studio_mint: "Collection mint",
    };
    return labels[action] ?? "Credits used";
  }
  return amount >= 0 ? "Credits received" : "Credits used";
}

/** Returns the user's credit summary (Credits.get_user_credits/2). */
export function getUserCredits(uid: string): UserCredits {
  const account = userAccount(uid);
  // A read must not create a ledger entry. Until the first mutation persists the
  // welcome grant, expose that grant as the user's starting wallet balance.
  const currentBalance = getEntry(grantTxId(uid)) ? balance(account) : INITIAL_CREDITS;
  const lastDripTime = getLastDripTime(uid);
  const nextDripTime = lastDripTime === 0 ? 0 : lastDripTime + DRIP_INTERVAL_SECONDS * 1000;
  const isDripAvailable = currentBalance < DRIP_CAP && (lastDripTime === 0 || Date.now() >= nextDripTime);

  const recentActivity = listEntries({ account })
    .slice(-12)
    .reverse()
    .map((e) => {
      const amount = e.postings
        .filter((posting) => posting.account === account)
        .reduce((sum, posting) => sum + posting.amount, 0);
      return {
        id: e.txId,
        type: e.type,
        label: activityLabel(e.type, amount, e.metadata),
        amount,
        timestamp: e.timestamp,
      };
    })
    .filter((activity) => activity.amount !== 0);

  return {
    creditsRemaining: currentBalance,
    creditsLimit: CREDIT_LIMIT,
    tier: SUBSCRIPTION_TIER,
    updateTime: latestUpdateTime(account),
    lastDripTime,
    nextDripTime,
    dripAmount: DRIP_AMOUNT,
    dripCap: DRIP_CAP,
    dripIntervalSeconds: DRIP_INTERVAL_SECONDS,
    isDripAvailable,
    recentActivity,
    serverTime: Date.now(),
  };
}

export { getEntry } from "./journal";
export { creditCost } from "../batches/orchestration/model";

function spendTxId(requestId: string | null, uid: string, cost: number, action: string | null): string {
  if (requestId) return `spend:${requestId}`;
  const seed = crypto
    .createHash("sha256")
    .update(JSON.stringify({ uid, cost, action, nonce: crypto.randomUUID() }))
    .digest("hex")
    .slice(0, 32);
  return `spend:${uid}:${seed}`;
}

/**
 * Spends credits (Credits.spend_credits/6). Moves cost from the user to revenue.
 * Returns the new balance, or an error (insufficient_credits / invalid_amount).
 */
export function spendCredits(
  uid: string,
  cost: number,
  opts: { model?: string | null; requestId?: string | null; action?: string | null } = {},
): CreditResult<{ creditsRemaining: number; previousCredits: number; duplicate?: boolean }> {
  if (!Number.isInteger(cost) || cost < 0) return { ok: false, error: "invalid_amount" };
  const ensured = ensureUserCredits(uid);
  if (!ensured.ok) return ensured;

  const account = userAccount(uid);
  if (cost === 0) {
    const cur = balance(account);
    return { ok: true, value: { creditsRemaining: cur, previousCredits: cur, duplicate: false } };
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
  const previousCredits = res.duplicate ? remaining : remaining + cost;
  return { ok: true, value: { creditsRemaining: remaining, previousCredits, duplicate: res.duplicate } };
}

function refundTxId(requestId: string | null, uid: string, amount: number): string {
  if (requestId) return `refund:${requestId}`;
  const seed = crypto
    .createHash("sha256")
    .update(JSON.stringify({ uid, amount, nonce: crypto.randomUUID() }))
    .digest("hex")
    .slice(0, 32);
  return `refund:${uid}:${seed}`;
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
  const ensured = ensureUserCredits(uid);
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
 * Pays credits from the revenue pool to a user (e.g. creator royalties).
 * Does not mint — transfers already-spent credits from sys:revenue.
 */
export function payoutFromRevenue(
  toUid: string,
  amount: number,
  opts: { txId: string; reason: string; collectionId?: string },
): CreditResult<number> {
  if (!Number.isInteger(amount) || amount <= 0) return { ok: false, error: "invalid_amount" };
  const ensured = ensureUserCredits(toUid);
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
  const ensured = ensureUserCredits(fromUid);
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

/**
 * Escrows credits for a marketplace auction bid (Marketplace.escrow_bid/3).
 * Debits bidder -> revenue, refunds previous bidder (if any) -> user, net revenue delta = amount - previousBid.
 */
export function escrowMarketplaceBid(
  bidderUid: string,
  auctionId: string,
  bidSeq: number,
  amount: number,
  previousUid: string | null,
  previousBid: number,
): CreditResult<{ duplicate: boolean }> {
  const ensured = ensureUserCredits(bidderUid);
  if (!ensured.ok) return ensured;

  const bidderAcct = userAccount(bidderUid);
  const requiredCredits = previousUid === bidderUid ? amount - previousBid : amount;
  if (balance(bidderAcct) < requiredCredits) {
    return { ok: false, error: "insufficient_credits" };
  }

  const txId = `marketplace_bid:${auctionId}:${bidSeq}`;
  const revenueDelta = amount - previousBid;

  const postings = [{ account: bidderAcct, amount: -amount }];
  if (previousUid && previousBid > 0) {
    postings.push({ account: userAccount(previousUid), amount: previousBid });
  }
  postings.push({ account: REVENUE, amount: revenueDelta });

  const res = record(txId, "marketplace_bid", postings, {
    uid: bidderUid,
    auctionId,
    amount,
    previousBidderUid: previousUid,
    previousBid,
  });
  if (!res.ok) return { ok: false, error: res.error };
  return { ok: true, value: { duplicate: res.duplicate } };
}

/**
 * Settles a marketplace sale from escrowed revenue to seller (and creator secondary royalty if applicable).
 */
export function settleMarketplaceSale(
  auctionId: string,
  sellerUid: string,
  buyerUid: string,
  amount: number,
  secondaryRoyalty = 0,
  creatorId?: string,
): CreditResult<{ duplicate: boolean }> {
  const ensuredSeller = ensureUserCredits(sellerUid);
  if (!ensuredSeller.ok) return ensuredSeller;
  if (secondaryRoyalty > 0 && creatorId) {
    const ensuredCreator = ensureUserCredits(creatorId);
    if (!ensuredCreator.ok) return ensuredCreator;
  }

  const saleTx = `marketplace_sale:${auctionId}`;
  const sellerProceeds = amount - secondaryRoyalty;

  const salePostings = [
    { account: REVENUE, amount: -amount },
    { account: userAccount(sellerUid), amount: sellerProceeds },
  ];
  if (secondaryRoyalty > 0 && creatorId) {
    salePostings.push({ account: userAccount(creatorId), amount: secondaryRoyalty });
  }

  const res = record(
    saleTx,
    "marketplace_sale",
    salePostings,
    {
      uid: buyerUid,
      sellerUid,
      amount,
      auctionId,
      secondaryRoyalty,
      creatorId,
    },
  );
  if (!res.ok) return { ok: false, error: res.error };
  return { ok: true, value: { duplicate: res.duplicate } };
}

export function claimDrip(uid: string, idempotencyKey?: string): CreditResult<{
  creditsAdded: number;
  creditsRemaining: number;
  claimId: string;
  claimedAt: string;
  nextDripTime: number;
  duplicate: boolean;
}> {
  const ensured = ensureUserCredits(uid);
  if (!ensured.ok) return ensured;

  const account = userAccount(uid);
  const now = Date.now();
  const dripIntervalMs = DRIP_INTERVAL_SECONDS * 1000;
  const requestToken = idempotencyKey
    ? crypto.createHash("sha256").update(`${uid}:${idempotencyKey}`).digest("hex").slice(0, 32)
    : String(Math.floor(now / dripIntervalMs));
  const txId = `drip:${uid}:${requestToken}`;

  const existing = getEntry(txId);
  if (existing) {
    const posting = existing.postings.find((item) => item.account === account);
    const claimedAt = existing.timestamp;
    return {
      ok: true,
      value: {
        creditsAdded: posting?.amount ?? 0,
        creditsRemaining: balance(account),
        claimId: existing.txId,
        claimedAt,
        nextDripTime: new Date(claimedAt).getTime() + dripIntervalMs,
        duplicate: true,
      },
    };
  }

  const current = balance(account);
  if (current >= DRIP_CAP) return { ok: false, error: "tank_full" };

  const lastDripTime = getLastDripTime(uid);

  if (lastDripTime > 0 && now - lastDripTime < dripIntervalMs) {
    return { ok: false, error: "drip_on_cooldown" };
  }

  const amountToGrant = Math.min(DRIP_AMOUNT, DRIP_CAP - current);

  if (amountToGrant <= 0) {
    return { ok: false, error: "tank_full" };
  }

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
      claimId: res.entry.txId,
      claimedAt: res.entry.timestamp,
      nextDripTime: new Date(res.entry.timestamp).getTime() + dripIntervalMs,
      duplicate: res.duplicate,
    },
  };
}


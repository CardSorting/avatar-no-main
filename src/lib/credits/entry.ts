import crypto from "node:crypto";
import { isValidAccount } from "./accounts";

/**
 * Immutable ledger entry with hash-chained integrity.
 * Port of legacy Elixir ledger/entry.ex.
 *
 * Each entry records balanced signed postings — the sum of all posting amounts
 * in an entry must be zero (double-entry bookkeeping). Entries are hash-chained:
 * each entry's hash covers its content + the previous entry's hash.
 *
 * NOTE ON HASH PARITY: the canonical JSON + sha256 scheme below is internally
 * deterministic in JS. The local dev ledger file is regenerable; hashes only
 * need to be self-consistent so the chain, balance projection, and tamper
 * detection all hold.
 */

export interface Posting {
  account: string;
  amount: number; // signed integer, non-zero
}

export type EntryType =
  | "grant"
  | "spend"
  | "refund"
  | "adjustment"
  | "transfer"
  | "marketplace_bid"
  | "marketplace_sale"
  | "drip"
  | "payout"
  | "collect";

/** Historical ledgers may contain purchases from the retired paid-credit flow. */
export type StoredEntryType = EntryType | "purchase";

const ENTRY_TYPES: ReadonlySet<string> = new Set([
  "grant",
  "spend",
  "refund",
  "adjustment",
  "transfer",
  "marketplace_bid",
  "marketplace_sale",
  "drip",
  "payout",
  "collect",
]);

export interface LedgerEntry {
  seq: number;
  prevHash: string;
  txId: string;
  timestamp: string;
  type: StoredEntryType;
  postings: Posting[];
  metadata: Record<string, unknown>;
  hash: string;
}

export const GENESIS_HASH = "0".repeat(64);

export type BuildResult = { ok: true; entry: LedgerEntry } | { ok: false; error: string };

function validPosting(p: Posting): boolean {
  return (
    typeof p.account === "string" &&
    Number.isInteger(p.amount) &&
    p.amount !== 0 &&
    isValidAccount(p.account)
  );
}

export function postingsBalanced(postings: Posting[]): boolean {
  return postings.reduce((sum, p) => sum + p.amount, 0) === 0;
}

function validatePostings(postings: Posting[]): string | null {
  if (!Array.isArray(postings) || postings.length === 0) return "invalid_posting";
  if (!postings.every(validPosting)) return "invalid_posting";
  if (!postingsBalanced(postings)) return "unbalanced_postings";
  return null;
}

/** Drops null/undefined metadata values (Entry.normalize_metadata). */
function normalizeMetadata(metadata: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(metadata ?? {})) {
    if (v !== null && v !== undefined) out[k] = v;
  }
  return out;
}

/** Recursively sorts object keys for canonical, deterministic JSON. */
function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (value && typeof value === "object") {
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(value as Record<string, unknown>).sort()) {
      sorted[key] = sortKeys((value as Record<string, unknown>)[key]);
    }
    return sorted;
  }
  return value;
}

function canonicalJson(value: unknown): string {
  return JSON.stringify(sortKeys(value));
}

/** The hash input map (Entry.canonical_map) — everything except `hash`. */
function canonicalMap(entry: Omit<LedgerEntry, "hash">): Record<string, unknown> {
  return {
    metadata: entry.metadata,
    postings: entry.postings.map((p) => ({ account: p.account, amount: p.amount })),
    prev_hash: entry.prevHash,
    seq: entry.seq,
    timestamp: entry.timestamp,
    tx_id: entry.txId,
    type: entry.type,
  };
}

export function computeHash(entry: Omit<LedgerEntry, "hash">): string {
  return crypto.createHash("sha256").update(canonicalJson(canonicalMap(entry))).digest("hex");
}

export function buildEntry(
  seq: number,
  prevHash: string,
  txId: string,
  type: string,
  postings: Posting[],
  metadata: Record<string, unknown> = {},
): BuildResult {
  const postingErr = validatePostings(postings);
  if (postingErr) return { ok: false, error: postingErr };
  if (!txId || typeof txId !== "string") return { ok: false, error: "invalid_tx_id" };
  if (!ENTRY_TYPES.has(type)) return { ok: false, error: "invalid_type" };

  const withoutHash: Omit<LedgerEntry, "hash"> = {
    seq,
    prevHash,
    txId,
    timestamp: new Date().toISOString(),
    type: type as EntryType,
    postings: postings.map((p) => ({ account: p.account, amount: p.amount })),
    metadata: normalizeMetadata(metadata),
  };

  return { ok: true, entry: { ...withoutHash, hash: computeHash(withoutHash) } };
}

// ---- JSONL serialization (Entry.to_jsonl / from_jsonl) ----

export function toJsonl(entry: LedgerEntry): string {
  return canonicalJson({
    hash: entry.hash,
    metadata: entry.metadata,
    postings: entry.postings.map((p) => ({ account: p.account, amount: p.amount })),
    prev_hash: entry.prevHash,
    seq: entry.seq,
    timestamp: entry.timestamp,
    tx_id: entry.txId,
    type: entry.type,
  });
}

export function fromJsonl(line: string): LedgerEntry | null {
  let map: Record<string, unknown>;
  try {
    map = JSON.parse(line) as Record<string, unknown>;
  } catch {
    return null;
  }
  const postings = map.postings;
  if (!Array.isArray(postings)) return null;
  const decoded: Posting[] = postings.map((p) => {
    const r = p as Record<string, unknown>;
    return { account: String(r.account), amount: Number(r.amount) };
  });
  if (!decoded.every(validPosting)) return null;

  const entry: LedgerEntry = {
    seq: Number(map.seq),
    prevHash: String(map.prev_hash),
    txId: String(map.tx_id),
    timestamp: String(map.timestamp),
    type: map.type as StoredEntryType,
    postings: decoded,
    metadata: (map.metadata as Record<string, unknown>) ?? {},
    hash: String(map.hash),
  };

  // verify hash on load (Entry.deserialize)
  if (computeHash(entry) !== entry.hash) return null;
  return entry;
}

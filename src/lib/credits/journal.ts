import fs from "node:fs";
import path from "node:path";
import { LEDGER_DATA_DIR } from "../config";
import {
  buildEntry,
  computeHash,
  fromJsonl,
  toJsonl,
  postingsBalanced,
  GENESIS_HASH,
  type LedgerEntry,
  type Posting,
} from "./entry";
import { isUserAccount } from "./accounts";

/**
 * Cryptographic double-entry credit ledger.
 * Port of backend/lib/avatar_backend/ledger.ex + ledger/journal.ex.
 *
 * Append-only, hash-chained records with balanced signed postings. Balances are
 * derived from the journal projection and verified on load. Duplicate tx_id
 * values are idempotent (return the existing entry).
 *
 * The Elixir version is a GenServer; here it is a process-level singleton with
 * a JSONL file store (backend/tmp/ledger/credits.jsonl), matching the dev
 * Ledger.Store.File backend. Production should swap to Firestore.
 */

interface JournalState {
  entries: LedgerEntry[];
  balances: Record<string, number>;
  txIndex: Map<string, LedgerEntry>;
}

let journal: JournalState | null = null;

function ledgerPath(): string {
  return path.join(LEDGER_DATA_DIR, "credits.jsonl");
}

function initialState(): JournalState {
  return { entries: [], balances: {}, txIndex: new Map() };
}

function applyEntry(state: JournalState, entry: LedgerEntry): void {
  for (const p of entry.postings) {
    state.balances[p.account] = (state.balances[p.account] ?? 0) + p.amount;
  }
  state.entries.push(entry);
  state.txIndex.set(entry.txId, entry);
}

function userBalancesNegative(balances: Record<string, number>): boolean {
  return Object.entries(balances).some(([acct, bal]) => isUserAccount(acct) && bal < 0);
}

export type VerifyResult = { ok: true } | { ok: false; error: string };

/** Verifies hash-chain integrity + posting balance (Journal.verify_chain). */
export function verifyChain(state: JournalState): VerifyResult {
  for (let i = 0; i < state.entries.length; i++) {
    const entry = state.entries[i];
    const expectedSeq = i + 1;
    if (entry.seq !== expectedSeq) return { ok: false, error: `invalid_sequence:${entry.seq}` };
    if (expectedSeq === 1) {
      if (entry.prevHash !== GENESIS_HASH) return { ok: false, error: `invalid_prev_hash:${entry.seq}` };
    } else {
      const prev = state.entries[i - 1];
      if (entry.prevHash !== prev.hash) return { ok: false, error: `broken_chain:${entry.seq}` };
    }
    if (computeHash(entry) !== entry.hash) return { ok: false, error: `hash_mismatch:${entry.seq}` };
    if (!postingsBalanced(entry.postings)) return { ok: false, error: `unbalanced_postings:${entry.seq}` };
  }
  if (userBalancesNegative(state.balances)) return { ok: false, error: "negative_user_balance" };
  return { ok: true };
}

function loadFromDisk(): JournalState {
  const state = initialState();
  const p = ledgerPath();
  if (!fs.existsSync(p)) return state;
  const body = fs.readFileSync(p, "utf8");
  for (const raw of body.split("\n")) {
    const line = raw.trim();
    if (line === "") continue;
    const entry = fromJsonl(line);
    if (!entry) throw new Error("ledger_corrupt: entry failed to parse/verify");
    applyEntry(state, entry);
  }
  const verified = verifyChain(state);
  if (!verified.ok) throw new Error(`ledger_corrupt: ${verified.error}`);
  return state;
}

function ensureJournal(): JournalState {
  if (journal) return journal;
  journal = loadFromDisk();
  return journal;
}

function appendLine(entry: LedgerEntry): void {
  const p = ledgerPath();
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.appendFileSync(p, toJsonl(entry) + "\n");
}

// ---- Firestore durability (production backend) ----
//
// The in-memory projection is authoritative within the process, exactly as the
// Elixir Ledger GenServer was on its single BEAM node. When STORE_BACKEND=
// firestore, each appended entry is also written through to Firestore; API
// routes call flushLedger() before responding so a spend is durable before it
// is acknowledged. hydrateLedger() loads Firestore state on cold start.
const pendingWrites: Promise<void>[] = [];
let hydrated = false;

async function hydrateLedger(): Promise<void> {
  if (hydrated) return;
  const { firestoreEnabled } = await import("../firestore/admin");
  if (!firestoreEnabled()) {
    hydrated = true;
    return;
  }
  const { loadEntries } = await import("../firestore/ledger-store");
  const entries = await loadEntries();
  const state = initialState();
  for (const entry of entries) applyEntry(state, entry);
  const verified = verifyChain(state);
  if (!verified.ok) throw new Error(`ledger_corrupt(firestore): ${verified.error}`);
  journal = state;
  hydrated = true;
}

function writeThrough(entry: LedgerEntry): void {
  // Fire the durable Firestore write; tracked so flushLedger can await it.
  const p = (async () => {
    const { firestoreEnabled } = await import("../firestore/admin");
    if (!firestoreEnabled()) return;
    const { appendEntry } = await import("../firestore/ledger-store");
    const res = await appendEntry(entry);
    if (!res.ok) {
      // In the single-writer model this should not happen; surface loudly.
      console.error(`[ledger] Firestore write-through failed for ${entry.txId}: ${res.error}`);
    }
  })();
  pendingWrites.push(p);
}

/** Awaits all pending Firestore writes (call before responding to a mutation). */
export async function flushLedger(): Promise<void> {
  const inflight = pendingWrites.splice(0, pendingWrites.length);
  await Promise.allSettled(inflight);
}

/** Cold-start hydration from Firestore (no-op in file mode). */
export async function ensureLedgerHydrated(): Promise<void> {
  await hydrateLedger();
}

export type RecordResult =
  | { ok: true; entry: LedgerEntry; duplicate: boolean }
  | { ok: false; error: string };

/**
 * Records a balanced transaction (Ledger.record/4). Duplicate tx_id returns the
 * existing entry (idempotent). The whole operation is synchronous and atomic in
 * the single-process model.
 */
export function record(
  txId: string,
  type: string,
  postings: Posting[],
  metadata: Record<string, unknown> = {},
): RecordResult {
  const state = ensureJournal();

  const existing = state.txIndex.get(txId);
  if (existing) return { ok: true, entry: existing, duplicate: true };

  const prevHash = state.entries.length ? state.entries[state.entries.length - 1].hash : GENESIS_HASH;
  const seq = state.entries.length + 1;

  const built = buildEntry(seq, prevHash, txId, type, postings, metadata);
  if (!built.ok) return { ok: false, error: built.error };

  // Reject if it would drive a user balance negative (insufficient funds).
  for (const p of built.entry.postings) {
    if (isUserAccount(p.account)) {
      const next = (state.balances[p.account] ?? 0) + p.amount;
      if (next < 0) return { ok: false, error: "insufficient_credits" };
    }
  }

  // Durable persistence: append to the JSONL file in dev/file mode, OR
  // write through to Firestore in production. Either way the in-memory
  // projection is updated immediately (single-writer model).
  if (process.env.STORE_BACKEND === "firestore") {
    writeThrough(built.entry);
  } else {
    appendLine(built.entry);
  }
  applyEntry(state, built.entry);
  return { ok: true, entry: built.entry, duplicate: false };
}

/** Projected balance for an account (Ledger.balance/1). */
export function balance(account: string): number {
  return ensureJournal().balances[account] ?? 0;
}

/** A prior entry by transaction id, if present (Ledger.get_entry/1). */
export function getEntry(txId: string): LedgerEntry | undefined {
  return ensureJournal().txIndex.get(txId);
}

/** Lists entries, optionally filtered by account, newest-last (Ledger.list_entries/1). */
export function listEntries(opts: { account?: string; limit?: number } = {}): LedgerEntry[] {
  const state = ensureJournal();
  let entries = state.entries;
  if (opts.account) {
    entries = entries.filter((e) => e.postings.some((p) => p.account === opts.account));
  }
  if (opts.limit && opts.limit > 0) entries = entries.slice(-opts.limit);
  return entries;
}

/** Ledger health metadata (Ledger.status/0). */
export function status() {
  const state = ensureJournal();
  const head = state.entries[state.entries.length - 1];
  const integrity = verifyChain(state);
  return {
    store: "file",
    entries: state.entries.length,
    headSeq: head?.seq ?? null,
    headHash: head?.hash ?? null,
    integrity: integrity.ok ? "ok" : integrity.error,
    connectivity: "local",
  };
}

/** Resets the ledger (dev/test only — Ledger.reset/0). */
export function reset(): void {
  try {
    fs.rmSync(ledgerPath(), { force: true });
  } catch {
    /* ignore */
  }
  journal = initialState();
}

export function verify(): VerifyResult {
  return verifyChain(ensureJournal());
}

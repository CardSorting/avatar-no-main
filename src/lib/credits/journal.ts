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
 * Port of legacy Elixir ledger.ex + ledger/journal.ex.
 *
 * Append-only, hash-chained records with balanced signed postings. Balances are
 * derived from the journal projection and verified on load. Duplicate tx_id
 * values are idempotent (return the existing entry).
 *
 * Process-level singleton with a JSONL file store
 * (.tmp/ledger/credits.jsonl by default) and PostgreSQL durability in production.
 */

interface JournalState {
  entries: LedgerEntry[];
  balances: Record<string, number>;
  txIndex: Map<string, LedgerEntry>;
  accountEntries: Map<string, LedgerEntry[]>;
}

let journal: JournalState | null = null;

function ledgerPath(): string {
  return path.join(LEDGER_DATA_DIR, "credits.jsonl");
}

function initialState(): JournalState {
  return { entries: [], balances: {}, txIndex: new Map(), accountEntries: new Map() };
}

function applyEntry(state: JournalState, entry: LedgerEntry): void {
  const touchedAccounts = new Set<string>();
  for (const p of entry.postings) {
    state.balances[p.account] = (state.balances[p.account] ?? 0) + p.amount;
    touchedAccounts.add(p.account);
  }
  state.entries.push(entry);
  state.txIndex.set(entry.txId, entry);
  for (const account of touchedAccounts) {
    const entries = state.accountEntries.get(account) ?? [];
    entries.push(entry);
    state.accountEntries.set(account, entries);
  }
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

// ---- PostgreSQL durability (production backend) ----
//
// The in-memory projection serves synchronous domain operations within a
// process. When STORE_BACKEND=postgres, entries are queued in journal order and
// committed before mutation routes respond; PostgreSQL remains authoritative.
const pendingEntries: LedgerEntry[] = [];
let flushTail: Promise<void> = Promise.resolve();
let syncTail: Promise<void> = Promise.resolve();
let hydrated = false;

async function loadPostgresJournal(): Promise<JournalState> {
  const { loadEntries } = await import("../db/ledger-store");
  const entries = await loadEntries();
  const state = initialState();
  for (const entry of entries) applyEntry(state, entry);
  const verified = verifyChain(state);
  if (!verified.ok) throw new Error(`ledger_corrupt(postgres): ${verified.error}`);
  return state;
}

async function hydrateLedger(): Promise<void> {
  if (hydrated) return;
  const { dbEnabled } = await import("../db/pool");
  if (!dbEnabled()) {
    hydrated = true;
    return;
  }
  journal = await loadPostgresJournal();
  hydrated = true;
}

async function syncPostgresJournal(): Promise<void> {
  await hydrateLedger();
  const { dbEnabled } = await import("../db/pool");
  if (!dbEnabled() || pendingEntries.length > 0) return;

  // Do not compare against the durable head while this process is still
  // committing entries from a previous request.
  await flushTail;
  if (pendingEntries.length > 0) return;

  const state = ensureJournal();
  const { loadJournalSince } = await import("../db/ledger-store");
  const durable = await loadJournalSince(state.entries.length);
  const localHead = state.entries[state.entries.length - 1];

  if (durable.headSeq < state.entries.length) {
    journal = await loadPostgresJournal();
    return;
  }

  for (const entry of durable.entries) applyEntry(state, entry);
  const syncedHead = state.entries[state.entries.length - 1];
  const hashesMatch =
    durable.headSeq === state.entries.length &&
    durable.headHash === (syncedHead?.hash ?? GENESIS_HASH);

  if (!hashesMatch || (durable.headSeq === 0 && localHead && durable.headHash === GENESIS_HASH)) {
    journal = await loadPostgresJournal();
    return;
  }

  const verified = verifyChain(state);
  if (!verified.ok) throw new Error(`ledger_corrupt(postgres): ${verified.error}`);
}

function writeThrough(entry: LedgerEntry): void {
  pendingEntries.push(entry);
}

/** Commits pending entries in chain order and rejects when durability fails. */
export async function flushLedger(): Promise<void> {
  const run = flushTail.then(async () => {
    const inflight = pendingEntries.splice(0, pendingEntries.length);
    if (inflight.length === 0) return;

    const { appendEntry } = await import("../db/ledger-store");
    for (const entry of inflight) {
      const result = await appendEntry(entry);
      if (!result.ok) {
        // Discard the rejected local projection before any caller can continue
        // using credits that PostgreSQL never accepted.
        journal = await loadPostgresJournal();
        throw new Error(`ledger_write_failed:${result.error}:${entry.txId}`);
      }
    }
  });

  // Keep the queue usable after an individual request observes the rejection.
  flushTail = run.catch(() => undefined);
  await run;
}

/** Cold-start hydration from PostgreSQL (no-op in file mode). */
export async function ensureLedgerHydrated(): Promise<void> {
  const run = syncTail.then(syncPostgresJournal);
  syncTail = run.catch(() => undefined);
  await run;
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

  // Validate the net movement per user account. Transactions such as raising
  // your own auction bid debit the new escrow and refund the old escrow in one
  // entry; checking individual postings would reject a solvent net movement.
  const netUserMovements = new Map<string, number>();
  for (const posting of built.entry.postings) {
    if (!isUserAccount(posting.account)) continue;
    netUserMovements.set(
      posting.account,
      (netUserMovements.get(posting.account) ?? 0) + posting.amount,
    );
  }
  for (const [account, movement] of netUserMovements) {
    if ((state.balances[account] ?? 0) + movement < 0) {
      return { ok: false, error: "insufficient_credits" };
    }
  }

  // Durable persistence: append to JSONL in dev or queue a PostgreSQL append.
  // Mutation routes flush the queue before acknowledging the operation.
  if (process.env.STORE_BACKEND === "postgres") {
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
  let entries = opts.account ? (state.accountEntries.get(opts.account) ?? []) : state.entries;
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

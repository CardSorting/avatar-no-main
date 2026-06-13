import { getDb } from "./admin";
import type { LedgerEntry } from "../credits/entry";
import { GENESIS_HASH } from "../credits/entry";

/**
 * Firestore-backed append-only ledger store for production.
 * Port of backend/lib/avatar_backend/ledger/store/firestore.ex.
 *
 * Collections:
 *   - ledger_entries/{txId}   — hash-chained journal entries (server write only)
 *   - ledger_accounts/{acct}  — projected balances for client reads (increment)
 *   - ledger_meta/head        — latest {seq, hash, txId} pointer (CAS guard)
 *
 * append() runs in a Firestore transaction: it re-reads head, validates the
 * chain continuation, writes the entry + new head + account increments
 * atomically. This is the SDK equivalent of the Elixir REST :commit with
 * currentDocument.updateTime precondition (optimistic concurrency).
 */

const ENTRIES = "ledger_entries";
const ACCOUNTS = "ledger_accounts";
const META = "ledger_meta";
const HEAD = "head";

/** Loads all entries ordered by seq (Store.Firestore.load/0). */
export async function loadEntries(): Promise<LedgerEntry[]> {
  const db = await getDb();
  const snap = await db.collection(ENTRIES).orderBy("seq", "asc").get();
  const entries: LedgerEntry[] = [];
  for (const doc of snap.docs) {
    const data = doc.data() as { entryJson?: string };
    if (typeof data.entryJson !== "string") continue;
    try {
      entries.push(JSON.parse(data.entryJson) as LedgerEntry);
    } catch {
      /* skip malformed */
    }
  }
  return entries;
}

export interface AppendResult {
  ok: boolean;
  error?: "stale_journal" | "already_exists" | "firestore_unavailable";
}

/**
 * Appends an entry transactionally (Store.Firestore.append/1).
 * Idempotent: if the txId doc already exists, returns ok. If the head moved
 * underneath us (another writer), returns stale_journal so the caller can
 * reload and retry (matches Ledger.do_record retry-on-:stale_journal).
 */
export async function appendEntry(entry: LedgerEntry): Promise<AppendResult> {
  const db = await getDb();
  const { FieldValue } = await import("firebase-admin/firestore");

  try {
    await db.runTransaction(async (tx) => {
      const entryRef = db.collection(ENTRIES).doc(entry.txId);
      const headRef = db.collection(META).doc(HEAD);

      const [entrySnap, headSnap] = await Promise.all([tx.get(entryRef), tx.get(headRef)]);
      if (entrySnap.exists) return; // idempotent

      const head = headSnap.exists
        ? (headSnap.data() as { seq?: number; hash?: string })
        : { seq: 0, hash: GENESIS_HASH };
      const headSeq = head.seq ?? 0;
      const headHash = head.hash ?? GENESIS_HASH;

      const valid =
        (headSeq === 0 && entry.seq === 1 && entry.prevHash === GENESIS_HASH) ||
        (entry.seq === headSeq + 1 && entry.prevHash === headHash);
      if (!valid) {
        throw new StaleJournalError();
      }

      tx.set(entryRef, {
        seq: entry.seq,
        prevHash: entry.prevHash,
        txId: entry.txId,
        timestamp: entry.timestamp,
        type: entry.type,
        hash: entry.hash,
        uid: (entry.metadata.uid as string) ?? null,
        entryJson: JSON.stringify(entry),
      });

      tx.set(headRef, { seq: entry.seq, hash: entry.hash, txId: entry.txId, updatedAt: new Date().toISOString() });

      // Account balance projection (FieldValue.increment per posting).
      for (const posting of entry.postings) {
        const acctRef = db.collection(ACCOUNTS).doc(posting.account.replace(/\//g, "_"));
        tx.set(
          acctRef,
          {
            accountId: posting.account,
            balance: FieldValue.increment(posting.amount),
            updatedAt: new Date().toISOString(),
          },
          { merge: true },
        );
      }
    });
    return { ok: true };
  } catch (e) {
    if (e instanceof StaleJournalError) return { ok: false, error: "stale_journal" };
    return { ok: false, error: "firestore_unavailable" };
  }
}

class StaleJournalError extends Error {}

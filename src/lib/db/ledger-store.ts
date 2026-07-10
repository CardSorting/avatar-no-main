import { getPool, dbEnabled, withTx } from "./pool";
import type { PoolClient } from "pg";
import type { LedgerEntry } from "../credits/entry";
import { GENESIS_HASH } from "../credits/entry";

/**
 * PostgreSQL-backed append-only ledger store for production.
 * Replaces the former Firestore ledger store.
 *
 * Tables:
 *   - ledger_entries  — hash-chained journal entries (one row per txId)
 *   - ledger_accounts — projected balances for client reads (increment)
 *   - ledger_meta     — latest {seq, hash, txId} pointer (CAS guard)
 *
 * append() runs in a transaction: it re-reads head, validates the chain
 * continuation, writes the entry + new head + account increments atomically.
 */

const ENTRIES = "ledger_entries";
const ACCOUNTS = "ledger_accounts";
const META = "ledger_meta";
const HEAD = "head";

let tablesReady = false;

async function ensureTables(client: PoolClient): Promise<void> {
  if (tablesReady) return;
  await client.query(`
    CREATE TABLE IF NOT EXISTS ${ENTRIES} (
      tx_id TEXT PRIMARY KEY,
      seq INTEGER NOT NULL UNIQUE,
      prev_hash TEXT NOT NULL,
      hash TEXT NOT NULL,
      type TEXT NOT NULL,
      timestamp TEXT NOT NULL,
      uid TEXT,
      entry_json JSONB NOT NULL
    );
    CREATE TABLE IF NOT EXISTS ${ACCOUNTS} (
      account_id TEXT PRIMARY KEY,
      balance BIGINT NOT NULL DEFAULT 0,
      updated_at TIMESTAMPTZ DEFAULT now()
    );
    CREATE TABLE IF NOT EXISTS ${META} (
      key TEXT PRIMARY KEY,
      seq INTEGER NOT NULL DEFAULT 0,
      hash TEXT NOT NULL DEFAULT '${GENESIS_HASH}',
      tx_id TEXT,
      updated_at TIMESTAMPTZ DEFAULT now()
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_${ENTRIES}_seq_unique ON ${ENTRIES}(seq);
    INSERT INTO ${META} (key, seq, hash, tx_id)
    VALUES ('${HEAD}', 0, '${GENESIS_HASH}', NULL)
    ON CONFLICT (key) DO NOTHING;
  `);
  tablesReady = true;
}

/** Loads all entries ordered by seq. */
export async function loadEntries(): Promise<LedgerEntry[]> {
  if (!dbEnabled()) return [];
  const pool = getPool();
  const client = await pool.connect();
  try {
    await ensureTables(client);
    const res = await client.query(
      `SELECT entry_json FROM ${ENTRIES} ORDER BY seq ASC`,
    );
    return res.rows.map((r: Record<string, unknown>) => r.entry_json as LedgerEntry);
  } finally {
    client.release();
  }
}

/** Returns a consistent journal delta up to the head visible at query time. */
export async function loadJournalSince(seq: number): Promise<{
  entries: LedgerEntry[];
  headSeq: number;
  headHash: string;
}> {
  if (!dbEnabled()) return { entries: [], headSeq: 0, headHash: GENESIS_HASH };
  const pool = getPool();
  const client = await pool.connect();
  try {
    await ensureTables(client);
    const headRes = await client.query(`SELECT seq, hash FROM ${META} WHERE key = $1`, [HEAD]);
    const headSeq = headRes.rows.length > 0 ? Number(headRes.rows[0].seq) : 0;
    const headHash = headRes.rows.length > 0 ? String(headRes.rows[0].hash) : GENESIS_HASH;
    const entriesRes = await client.query(
      `SELECT entry_json FROM ${ENTRIES} WHERE seq > $1 AND seq <= $2 ORDER BY seq ASC`,
      [seq, headSeq],
    );
    return {
      entries: entriesRes.rows.map((row: Record<string, unknown>) => row.entry_json as LedgerEntry),
      headSeq,
      headHash,
    };
  } finally {
    client.release();
  }
}

export interface AppendResult {
  ok: boolean;
  error?: "stale_journal" | "already_exists" | "db_unavailable";
}

class StaleJournalError extends Error {}

/**
 * Appends an entry transactionally. Idempotent: if the txId already exists,
 * returns ok. If the head moved underneath us (another writer), returns
 * stale_journal so the caller can reload and retry.
 */
export async function appendEntry(entry: LedgerEntry): Promise<AppendResult> {
  if (!dbEnabled()) return { ok: false, error: "db_unavailable" };

  try {
    return await withTx(async (client) => {
      await ensureTables(client);

      // Lock the seeded head before either checking idempotency or appending.
      // This also serializes concurrent first writes to an empty journal.
      const headRes = await client.query(`SELECT seq, hash FROM ${META} WHERE key = $1 FOR UPDATE`, [HEAD]);
      const headSeq = headRes.rows.length > 0 ? (headRes.rows[0].seq as number) : 0;
      const headHash = headRes.rows.length > 0 ? (headRes.rows[0].hash as string) : GENESIS_HASH;

      const existing = await client.query(`SELECT 1 FROM ${ENTRIES} WHERE tx_id = $1`, [entry.txId]);
      if (existing.rows.length > 0) return { ok: true };

      const valid =
        (headSeq === 0 && entry.seq === 1 && entry.prevHash === GENESIS_HASH) ||
        (entry.seq === headSeq + 1 && entry.prevHash === headHash);
      if (!valid) throw new StaleJournalError();

      await client.query(
        `INSERT INTO ${ENTRIES} (tx_id, seq, prev_hash, hash, type, timestamp, uid, entry_json)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [
          entry.txId,
          entry.seq,
          entry.prevHash,
          entry.hash,
          entry.type,
          entry.timestamp,
          (entry.metadata.uid as string) ?? null,
          JSON.stringify(entry),
        ],
      );

      await client.query(
        `INSERT INTO ${META} (key, seq, hash, tx_id, updated_at)
         VALUES ($1, $2, $3, $4, now())
         ON CONFLICT (key) DO UPDATE SET seq = $2, hash = $3, tx_id = $4, updated_at = now()`,
        [HEAD, entry.seq, entry.hash, entry.txId],
      );

      for (const posting of entry.postings) {
        const acctKey = posting.account.replace(/\//g, "_");
        await client.query(
          `INSERT INTO ${ACCOUNTS} (account_id, balance, updated_at)
           VALUES ($1, $2, now())
           ON CONFLICT (account_id) DO UPDATE SET balance = ${ACCOUNTS}.balance + $2, updated_at = now()`,
          [acctKey, posting.amount],
        );
      }

      return { ok: true };
    });
  } catch (e) {
    if (e instanceof StaleJournalError) return { ok: false, error: "stale_journal" };
    return { ok: false, error: "db_unavailable" };
  }
}

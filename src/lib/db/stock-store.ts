import { getPool, dbEnabled } from "./pool";
import type { PoolClient } from "pg";

/**
 * PostgreSQL store for the gacha stock aggregate.
 * Replaces the Firestore gacha_stock/state single-doc pattern.
 * Uses a key-value table `kv_store` for single-row aggregates.
 */

const TABLE = "kv_store";
const KEY = "gacha_stock_state";
let tableReady = false;

async function ensureTable(client: PoolClient): Promise<void> {
  if (tableReady) return;
  await client.query(`
    CREATE TABLE IF NOT EXISTS ${TABLE} (
      key TEXT PRIMARY KEY,
      payload JSONB NOT NULL,
      updated_at TIMESTAMPTZ DEFAULT now()
    )
  `);
  tableReady = true;
}

export interface StockPayload {
  slots: Record<string, number>;
  characterRemaining: Record<string, number>;
}

/** Writes the stock aggregate (upsert). */
export async function writeStock(payload: StockPayload): Promise<void> {
  if (!dbEnabled()) return;
  const pool = getPool();
  const client = await pool.connect();
  try {
    await ensureTable(client);
    await client.query(
      `INSERT INTO ${TABLE} (key, payload, updated_at)
       VALUES ($1, $2, now())
       ON CONFLICT (key) DO UPDATE SET payload = $2, updated_at = now()`,
      [KEY, JSON.stringify(payload)],
    );
  } finally {
    client.release();
  }
}

/** Reads the stock aggregate, or null if not yet persisted. */
export async function readStock(): Promise<StockPayload | null> {
  if (!dbEnabled()) return null;
  const pool = getPool();
  const client = await pool.connect();
  try {
    await ensureTable(client);
    const res = await client.query(`SELECT payload FROM ${TABLE} WHERE key = $1`, [KEY]);
    if (res.rows.length === 0) return null;
    return res.rows[0].payload as StockPayload;
  } finally {
    client.release();
  }
}

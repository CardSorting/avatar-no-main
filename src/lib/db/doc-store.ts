import { getPool, dbEnabled, withTx, type getClient } from "./pool";
import type { PoolClient } from "pg";

/**
 * Generic document-collection persistence for entity stores (registry
 * instances, marketplace auctions, etc.). Each entity is stored as a JSON
 * payload in a `payload jsonb` column, with an indexed `id` primary key.
 * Last-write-wins per document, plus loadAll() for cold-start hydration.
 *
 * Tables are created lazily on first use if STORE_BACKEND=postgres.
 * Each "collection" maps to a table named after the collection argument.
 */

export interface DocStore<T> {
  loadAll(): Promise<T[]>;
  put(id: string, entity: T, indexed?: Record<string, unknown>): Promise<void>;
  remove(id: string): Promise<void>;
}

const tableCache = new Set<string>();

function tableName(collection: string): string {
  // Validate to prevent injection — only allow alphanumeric + underscore
  if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(collection)) {
    throw new Error(`Invalid collection name: ${collection}`);
  }
  return collection;
}

async function ensureTable(client: PoolClient, table: string): Promise<void> {
  if (tableCache.has(table)) return;
  await client.query(`
    CREATE TABLE IF NOT EXISTS "${table}" (
      id TEXT PRIMARY KEY,
      payload JSONB NOT NULL,
      indexed JSONB DEFAULT '{}',
      updated_at TIMESTAMPTZ DEFAULT now()
    )
  `);
  tableCache.add(table);
}

/** Returns a function bound to the importing client (for `withTx` usage). */
export { withTx, getClient };

export function docStore<T>(collection: string): DocStore<T> {
  const table = tableName(collection);

  return {
    async loadAll(): Promise<T[]> {
      if (!dbEnabled()) return [];
      const pool = getPool();
      const client = await pool.connect();
      try {
        await ensureTable(client, table);
        const res = await client.query(`SELECT payload FROM "${table}"`);
        return res.rows.map((r: Record<string, unknown>) => r.payload as T);
      } finally {
        client.release();
      }
    },

    async put(id: string, entity: T, indexed: Record<string, unknown> = {}): Promise<void> {
      if (!dbEnabled()) return;
      const pool = getPool();
      const client = await pool.connect();
      try {
        await ensureTable(client, table);
        await client.query(
          `INSERT INTO "${table}" (id, payload, indexed, updated_at)
           VALUES ($1, $2, $3, now())
           ON CONFLICT (id) DO UPDATE SET payload = $2, indexed = $3, updated_at = now()`,
          [id, JSON.stringify(entity), JSON.stringify(indexed)],
        );
      } finally {
        client.release();
      }
    },

    async remove(id: string): Promise<void> {
      if (!dbEnabled()) return;
      const pool = getPool();
      const client = await pool.connect();
      try {
        await ensureTable(client, table);
        await client.query(`DELETE FROM "${table}" WHERE id = $1`, [id]);
      } finally {
        client.release();
      }
    },
  };
}

/** Ensures a table exists within an existing transaction. */
export async function ensureTableInTx(client: PoolClient, collection: string): Promise<string> {
  const table = tableName(collection);
  await ensureTable(client, table);
  return table;
}

export { tableCache };

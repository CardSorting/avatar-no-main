import { Pool, type PoolClient } from "pg";

/**
 * PostgreSQL connection pool (production persistence backend).
 *
 * Replaces the former Firestore admin client. Uses DATABASE_URL or individual
 * PG_* env vars. The pool is lazily created and shared process-wide.
 *
 * STORE_BACKEND=postgres selects this backend; the file/in-memory dev stores
 * remain the default.
 */

let pool: Pool | null = null;

export function storeBackend(): "postgres" | "file" {
  return process.env.STORE_BACKEND === "postgres" ? "postgres" : "file";
}

/** True when PostgreSQL is the configured persistence backend. */
export function dbEnabled(): boolean {
  return storeBackend() === "postgres";
}

function resolveConnectionString(): string {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;

  const host = process.env.PGHOST ?? "localhost";
  const port = process.env.PGPORT ?? "5432";
  const user = process.env.PGUSER ?? "postgres";
  const password = process.env.PGPASSWORD ?? "";
  const database = process.env.PGDATABASE ?? "galx";
  return `postgresql://${user}:${password}@${host}:${port}/${database}`;
}

/** Returns the shared pg Pool, creating it on first call. */
export function getPool(): Pool {
  if (!pool) {
    pool = new Pool({ connectionString: resolveConnectionString(), max: 10 });
  }
  return pool;
}

/** Returns a pooled client for manual transaction control. Throws if db not configured. */
export async function getClient(): Promise<PoolClient> {
  if (!dbEnabled()) throw new Error("PostgreSQL backend is not enabled (STORE_BACKEND!=postgres)");
  return getPool().connect();
}

/**
 * Runs a callback inside a transaction. Commits on success, rolls back on error.
 * The client is always released back to the pool.
 */
export async function withTx<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await getClient();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

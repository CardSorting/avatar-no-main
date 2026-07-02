import { hash, compare } from "bcryptjs";
import type { PoolClient } from "pg";
import { getPool, dbEnabled } from "./pool";

/**
 * PostgreSQL user store with bcrypt password hashing.
 *
 * Users table: email (PK), name, password_hash, created_at, last_login_at.
 * Auto-created on first use. Password hashing via bcrypt (12 rounds).
 */

let tableReady = false;

async function ensureTable(client: PoolClient): Promise<void> {
  if (tableReady) return;
  await client.query(`
    CREATE TABLE IF NOT EXISTS users (
      email TEXT PRIMARY KEY,
      name TEXT,
      password_hash TEXT NOT NULL DEFAULT '',
      created_at TIMESTAMPTZ DEFAULT now(),
      last_login_at TIMESTAMPTZ DEFAULT now()
    )
  `);
  tableReady = true;
}

export interface UserRecord {
  email: string;
  name: string | null;
  passwordHash: string;
  createdAt: string;
  lastLoginAt: string;
}

/** Finds a user by email. */
export async function getUserByEmail(email: string): Promise<UserRecord | null> {
  if (!dbEnabled()) return null;
  const pool = getPool();
  const client = await pool.connect();
  try {
    await ensureTable(client);
    const res = await client.query("SELECT * FROM users WHERE email = $1", [email.toLowerCase().trim()]);
    if (res.rows.length === 0) return null;
    const r = res.rows[0];
    return {
      email: r.email,
      name: r.name,
      passwordHash: r.password_hash,
      createdAt: r.created_at?.toISOString?.() ?? r.created_at,
      lastLoginAt: r.last_login_at?.toISOString?.() ?? r.last_login_at,
    };
  } finally {
    client.release();
  }
}

/**
 * Creates a user with a bcrypt-hashed password.
 */
export async function createUser(email: string, password: string, name?: string): Promise<UserRecord> {
  if (!dbEnabled()) {
    throw new Error("PostgreSQL backend required for user creation (STORE_BACKEND=postgres)");
  }
  const pool = getPool();
  const client = await pool.connect();
  try {
    await ensureTable(client);
    const normalized = email.toLowerCase().trim();
    const passwordHash = await hash(password, 12);

    const res = await client.query(
      `INSERT INTO users (email, name, password_hash)
       VALUES ($1, $2, $3)
       ON CONFLICT (email) DO NOTHING
       RETURNING *`,
      [normalized, name ?? null, passwordHash],
    );
    if (res.rows.length === 0) throw new Error("A user with this email already exists");
    const r = res.rows[0];
    return {
      email: r.email,
      name: r.name,
      passwordHash: r.password_hash,
      createdAt: r.created_at?.toISOString?.() ?? r.created_at,
      lastLoginAt: r.last_login_at?.toISOString?.() ?? r.last_login_at,
    };
  } finally {
    client.release();
  }
}

/**
 * Verifies a password against the stored bcrypt hash.
 * Returns the user record on success, null on failure.
 */
export async function verifyCredentials(email: string, password: string): Promise<UserRecord | null> {
  const user = await getUserByEmail(email);
  if (!user) return null;
  const valid = await compare(password, user.passwordHash);
  if (!valid) return null;
  return user;
}

/** Updates the last_login_at timestamp. */
async function touchLogin(client: PoolClient, email: string): Promise<void> {
  await ensureTable(client);
  await client.query(`UPDATE users SET last_login_at = now() WHERE email = $1`, [email.toLowerCase().trim()]);
}

export { touchLogin };
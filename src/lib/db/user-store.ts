import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { compare, hash } from "bcryptjs";
import type { PoolClient } from "pg";
import { dbEnabled, getPool, withTx } from "./pool";

/**
 * Canonical user store for both supported persistence modes.
 *
 * Local development uses .tmp/auth/users.json; production uses PostgreSQL.
 * User ids are stable and deliberately separate from email addresses so an
 * email change never changes ownership of credits, avatars, or listings.
 */

const PASSWORD_ROUNDS = 12;
const DUMMY_PASSWORD_HASH = "$2b$12$wthTE2DWAoLnOw8SGGODieCZ1OyDFm.eD/cjnj91q8v6tNYCKdql6";
const LOCK_AFTER_ATTEMPTS = 10;
const LOCK_DURATION_MS = 15 * 60 * 1000;
const FILE_PATH = process.env.AUTH_DATA_FILE ?? path.join(process.cwd(), ".tmp", "auth", "users.json");
let tableReady: Promise<void> | null = null;
let fileMutation = Promise.resolve();
const unknownFailures = new Map<string, { attempts: number; lockedUntil: number }>();

export interface UserRecord {
  id: string;
  email: string;
  name: string | null;
  passwordHash: string;
  createdAt: string;
  updatedAt: string;
  lastLoginAt: string | null;
  failedAttempts: number;
  lockedUntil: string | null;
  authVersion: number;
}

interface UserFile {
  users: UserRecord[];
}

function now(): string {
  return new Date().toISOString();
}

function normalizeRecord(input: Partial<UserRecord> & Pick<UserRecord, "email" | "passwordHash">): UserRecord {
  const createdAt = input.createdAt ?? now();
  return {
    id: input.id ?? input.email,
    email: input.email.trim().toLowerCase(),
    name: input.name?.trim() || null,
    passwordHash: input.passwordHash,
    createdAt,
    updatedAt: input.updatedAt ?? createdAt,
    lastLoginAt: input.lastLoginAt ?? null,
    failedAttempts: Number.isInteger(input.failedAttempts) ? Math.max(0, input.failedAttempts ?? 0) : 0,
    lockedUntil: input.lockedUntil ?? null,
    authVersion: Number.isInteger(input.authVersion) ? Math.max(1, input.authVersion ?? 1) : 1,
  };
}

function readFile(): UserFile {
  try {
    const parsed = JSON.parse(fs.readFileSync(FILE_PATH, "utf8")) as Partial<UserFile>;
    return {
      users: Array.isArray(parsed.users)
        ? parsed.users
            .filter((user): user is UserRecord => Boolean(user?.email && user?.passwordHash))
            .map(normalizeRecord)
        : [],
    };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return { users: [] };
    throw new Error("The local account store could not be read", { cause: error });
  }
}

function writeFile(data: UserFile): void {
  fs.mkdirSync(path.dirname(FILE_PATH), { recursive: true, mode: 0o700 });
  const temporary = `${FILE_PATH}.${process.pid}.tmp`;
  fs.writeFileSync(temporary, `${JSON.stringify(data, null, 2)}\n`, { encoding: "utf8", mode: 0o600 });
  fs.renameSync(temporary, FILE_PATH);
}

async function mutateFile<T>(mutation: (data: UserFile) => T | Promise<T>): Promise<T> {
  const previous = fileMutation;
  let release!: () => void;
  fileMutation = new Promise<void>((resolve) => { release = resolve; });
  await previous;
  try {
    const data = readFile();
    const result = await mutation(data);
    writeFile(data);
    return result;
  } finally {
    release();
  }
}

async function ensureTable(client: PoolClient): Promise<void> {
  if (!tableReady) {
    tableReady = (async () => {
      await client.query(`
        CREATE TABLE IF NOT EXISTS users (
          email TEXT PRIMARY KEY,
          name TEXT,
          password_hash TEXT NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          last_login_at TIMESTAMPTZ
        )
      `);
      await client.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS id TEXT`);
      await client.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now()`);
      await client.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS failed_attempts INTEGER NOT NULL DEFAULT 0`);
      await client.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS locked_until TIMESTAMPTZ`);
      await client.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS auth_version INTEGER NOT NULL DEFAULT 1`);
      await client.query(`UPDATE users SET id = email WHERE id IS NULL OR id = ''`);
      await client.query(`CREATE UNIQUE INDEX IF NOT EXISTS users_id_unique ON users (id)`);
      await client.query(`ALTER TABLE users ALTER COLUMN id SET NOT NULL`);
    })().catch((error) => {
      tableReady = null;
      throw error;
    });
  }
  await tableReady;
}

function dateValue(value: unknown): string | null {
  if (!value) return null;
  return value instanceof Date ? value.toISOString() : String(value);
}

function fromRow(row: Record<string, unknown>): UserRecord {
  return {
    id: String(row.id),
    email: String(row.email),
    name: row.name ? String(row.name) : null,
    passwordHash: String(row.password_hash),
    createdAt: dateValue(row.created_at) ?? now(),
    updatedAt: dateValue(row.updated_at) ?? dateValue(row.created_at) ?? now(),
    lastLoginAt: dateValue(row.last_login_at),
    failedAttempts: Number(row.failed_attempts ?? 0),
    lockedUntil: dateValue(row.locked_until),
    authVersion: Number(row.auth_version ?? 1),
  };
}

async function postgresLookup(column: "id" | "email", value: string): Promise<UserRecord | null> {
  const client = await getPool().connect();
  try {
    await ensureTable(client);
    const result = await client.query(`SELECT * FROM users WHERE ${column} = $1`, [value]);
    return result.rows[0] ? fromRow(result.rows[0]) : null;
  } finally {
    client.release();
  }
}

export async function getUserByEmail(email: string): Promise<UserRecord | null> {
  const normalized = email.trim().toLowerCase();
  if (dbEnabled()) return postgresLookup("email", normalized);
  return readFile().users.find((user) => user.email === normalized) ?? null;
}

export async function getUserById(id: string): Promise<UserRecord | null> {
  if (!id) return null;
  if (dbEnabled()) return postgresLookup("id", id);
  return readFile().users.find((user) => user.id === id) ?? null;
}

export async function createUser(email: string, password: string, name?: string): Promise<UserRecord> {
  const normalizedEmail = email.trim().toLowerCase();
  const passwordHash = await hash(password, PASSWORD_ROUNDS);
  const timestamp = now();
  const user = normalizeRecord({
    id: randomUUID(),
    email: normalizedEmail,
    name,
    passwordHash,
    createdAt: timestamp,
    updatedAt: timestamp,
  });

  if (dbEnabled()) {
    return withTx(async (client) => {
      await ensureTable(client);
      const result = await client.query(
        `INSERT INTO users (id, email, name, password_hash, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $5)
         ON CONFLICT (email) DO NOTHING
         RETURNING *`,
        [user.id, user.email, user.name, user.passwordHash, timestamp],
      );
      if (!result.rows[0]) throw new Error("ACCOUNT_EXISTS");
      return fromRow(result.rows[0]);
    });
  }

  return mutateFile((data) => {
    if (data.users.some((entry) => entry.email === normalizedEmail)) throw new Error("ACCOUNT_EXISTS");
    data.users.push(user);
    return user;
  });
}

export async function verifyCredentials(email: string, password: string): Promise<UserRecord | null> {
  const user = await getUserByEmail(email);
  const valid = await compare(password, user?.passwordHash || DUMMY_PASSWORD_HASH);
  return valid && user ? user : null;
}

export async function verifyUserPassword(id: string, password: string): Promise<boolean> {
  const user = await getUserById(id);
  return Boolean(user?.passwordHash && await compare(password, user.passwordHash));
}

export async function recordSuccessfulLogin(id: string): Promise<void> {
  const timestamp = now();
  if (dbEnabled()) {
    const client = await getPool().connect();
    try {
      await ensureTable(client);
      await client.query(
        `UPDATE users SET last_login_at = $2, failed_attempts = 0, locked_until = NULL WHERE id = $1`,
        [id, timestamp],
      );
    } finally {
      client.release();
    }
    return;
  }
  await mutateFile((data) => {
    const user = data.users.find((entry) => entry.id === id);
    if (user) {
      user.lastLoginAt = timestamp;
      user.failedAttempts = 0;
      user.lockedUntil = null;
    }
  });
}

/** Returns the remaining lockout in milliseconds, or zero when login may proceed. */
export async function getLoginLockDelay(email: string): Promise<number> {
  const user = await getUserByEmail(email);
  if (user) {
    return user.lockedUntil ? Math.max(0, new Date(user.lockedUntil).getTime() - Date.now()) : 0;
  }
  return Math.max(0, (unknownFailures.get(email.trim().toLowerCase())?.lockedUntil ?? 0) - Date.now());
}

/** Records an actual failed password check and returns the resulting lockout. */
export async function recordFailedLogin(email: string): Promise<number> {
  const normalizedEmail = email.trim().toLowerCase();
  const existing = await getUserByEmail(normalizedEmail);
  if (!existing) {
    const failure = unknownFailures.get(normalizedEmail) ?? { attempts: 0, lockedUntil: 0 };
    failure.attempts += 1;
    if (failure.attempts >= LOCK_AFTER_ATTEMPTS) failure.lockedUntil = Date.now() + LOCK_DURATION_MS;
    unknownFailures.set(normalizedEmail, failure);
    return Math.max(0, failure.lockedUntil - Date.now());
  }
  if (dbEnabled()) {
    const client = await getPool().connect();
    try {
      await ensureTable(client);
      const result = await client.query(
        `UPDATE users
         SET failed_attempts = failed_attempts + 1,
             locked_until = CASE
               WHEN failed_attempts + 1 >= $2 THEN now() + interval '15 minutes'
               ELSE locked_until
             END
         WHERE email = $1
         RETURNING locked_until`,
        [normalizedEmail, LOCK_AFTER_ATTEMPTS],
      );
      const lockedUntil = dateValue(result.rows[0]?.locked_until);
      return lockedUntil ? Math.max(0, new Date(lockedUntil).getTime() - Date.now()) : 0;
    } finally {
      client.release();
    }
  }
  return mutateFile((data) => {
    const user = data.users.find((entry) => entry.email === normalizedEmail);
    if (!user) return 0;
    user.failedAttempts += 1;
    if (user.failedAttempts >= LOCK_AFTER_ATTEMPTS) {
      user.lockedUntil = new Date(Date.now() + LOCK_DURATION_MS).toISOString();
      return LOCK_DURATION_MS;
    }
    return 0;
  });
}

export async function updateUserProfile(
  id: string,
  values: { name: string | null; email: string },
): Promise<UserRecord> {
  const email = values.email.trim().toLowerCase();
  const name = values.name?.trim() || null;
  const timestamp = now();
  if (dbEnabled()) {
    try {
      return await withTx(async (client) => {
        await ensureTable(client);
        const result = await client.query(
          `UPDATE users SET email = $2, name = $3, updated_at = $4 WHERE id = $1 RETURNING *`,
          [id, email, name, timestamp],
        );
        if (!result.rows[0]) throw new Error("ACCOUNT_NOT_FOUND");
        return fromRow(result.rows[0]);
      });
    } catch (error) {
      if ((error as { code?: string }).code === "23505") throw new Error("ACCOUNT_EXISTS");
      throw error;
    }
  }
  return mutateFile((data) => {
    const user = data.users.find((entry) => entry.id === id);
    if (!user) throw new Error("ACCOUNT_NOT_FOUND");
    if (data.users.some((entry) => entry.id !== id && entry.email === email)) throw new Error("ACCOUNT_EXISTS");
    user.email = email;
    user.name = name;
    user.updatedAt = timestamp;
    return { ...user };
  });
}

export async function changeUserPassword(id: string, password: string): Promise<void> {
  const passwordHash = await hash(password, PASSWORD_ROUNDS);
  const timestamp = now();
  if (dbEnabled()) {
    const client = await getPool().connect();
    try {
      await ensureTable(client);
      const result = await client.query(
        `UPDATE users
         SET password_hash = $2, updated_at = $3, failed_attempts = 0,
             locked_until = NULL, auth_version = auth_version + 1
         WHERE id = $1`,
        [id, passwordHash, timestamp],
      );
      if (result.rowCount === 0) throw new Error("ACCOUNT_NOT_FOUND");
    } finally {
      client.release();
    }
    return;
  }
  await mutateFile((data) => {
    const user = data.users.find((entry) => entry.id === id);
    if (!user) throw new Error("ACCOUNT_NOT_FOUND");
    user.passwordHash = passwordHash;
    user.updatedAt = timestamp;
    user.failedAttempts = 0;
    user.lockedUntil = null;
    user.authVersion += 1;
  });
}

export async function deleteUser(id: string): Promise<void> {
  if (dbEnabled()) {
    const client = await getPool().connect();
    try {
      await ensureTable(client);
      await client.query("DELETE FROM users WHERE id = $1", [id]);
    } finally {
      client.release();
    }
    return;
  }
  await mutateFile((data) => {
    data.users = data.users.filter((entry) => entry.id !== id);
  });
}

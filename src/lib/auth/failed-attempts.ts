import { getPool, dbEnabled } from "../db/pool";

/**
 * Failed login attempt tracking with progressive lockout.
 *
 * In PostgreSQL mode, failed attempt counts and lockout timers are stored in
 * the `users` table (added columns). In file/dev mode, an in-memory store is
 * used so repeated sign-in tests still enforce limits.
 */

const MAX_FAILED_ATTEMPTS = 5; // After 5 fails, introduce delay
const LOCK_DURATION_MS = 15 * 60 * 1000; // 15-minute lockout after 10 fails
const DELAY_BASE_MS = 2000; // Base delay per additional fail beyond threshold

// In-memory fallback for dev/file mode
const memFailures = new Map<string, { count: number; lockedUntil: number }>();

/**
 * Records a failed login attempt. Returns the recommended delay in ms
 * the caller should wait before responding (to slow down brute-force).
 */
export async function recordFailedAttempt(email: string): Promise<number> {
  if (dbEnabled()) {
    const pool = getPool();
    const client = await pool.connect();
    try {
      await client.query(`
        ALTER TABLE users ADD COLUMN IF NOT EXISTS failed_attempts INTEGER DEFAULT 0;
        ALTER TABLE users ADD COLUMN IF NOT EXISTS locked_until TIMESTAMPTZ;
      `);
      const res = await client.query(
        `UPDATE users SET failed_attempts = COALESCE(failed_attempts, 0) + 1
         WHERE email = $1
         RETURNING failed_attempts, locked_until`,
        [email.toLowerCase().trim()],
      );
      if (res.rows.length === 0) return 0;
      const attempts = res.rows[0].failed_attempts as number;
      const lockedUntil = res.rows[0].locked_until as string | null;

      if (lockedUntil && new Date(lockedUntil) > new Date()) {
        return LOCK_DURATION_MS;
      }

      if (attempts >= 10) {
        await client.query(
          `UPDATE users SET locked_until = now() + interval '15 minutes' WHERE email = $1`,
          [email.toLowerCase().trim()],
        );
        return LOCK_DURATION_MS;
      }

      if (attempts >= MAX_FAILED_ATTEMPTS) {
        const extra = attempts - MAX_FAILED_ATTEMPTS;
        return DELAY_BASE_MS * (extra + 1);
      }
      return 0;
    } catch {
      return 0;
    } finally {
      client.release();
    }
  }

  // In-memory fallback
  const entry = memFailures.get(email) ?? { count: 0, lockedUntil: 0 };
  entry.count += 1;
  if (entry.lockedUntil > Date.now()) {
    memFailures.set(email, entry);
    return LOCK_DURATION_MS;
  }
  if (entry.count >= 10) {
    entry.lockedUntil = Date.now() + LOCK_DURATION_MS;
    memFailures.set(email, entry);
    return LOCK_DURATION_MS;
  }
  memFailures.set(email, entry);
  if (entry.count >= MAX_FAILED_ATTEMPTS) {
    return DELAY_BASE_MS * (entry.count - MAX_FAILED_ATTEMPTS + 1);
  }
  return 0;
}

/** Clears failed attempts on successful login. */
export async function clearFailedAttempts(email: string): Promise<void> {
  if (dbEnabled()) {
    const pool = getPool();
    const client = await pool.connect();
    try {
      await client.query(
        `UPDATE users SET failed_attempts = 0, locked_until = NULL WHERE email = $1`,
        [email.toLowerCase().trim()],
      );
    } catch {
      /* best-effort */
    } finally {
      client.release();
    }
    return;
  }
  const entry = memFailures.get(email);
  if (entry) {
    entry.count = 0;
    entry.lockedUntil = 0;
  }
}
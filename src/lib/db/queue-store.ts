import { getPool, dbEnabled, withTx } from "./pool";
import type { PoolClient } from "pg";

/**
 * PostgreSQL-backed orchestration queue for batch job scheduling.
 * Replaces the Firestore orchestration_queue collection.
 *
 * Provides enqueue, claimNextJob (with concurrency caps + lease timeouts),
 * removeJob, cancelBatchJobs, and count-based queries for wait-time estimation.
 */

const TABLE = "orchestration_queue";
let tableReady = false;

export interface QueueEntry {
  jobId: string;
  batchId: string;
  userId: string;
  status: "pending" | "dispatched";
  createdAt: string;
  startedAt: string | null;
  workerId: string | null;
}

async function ensureTable(client: PoolClient): Promise<void> {
  if (tableReady) return;
  await client.query(`
    CREATE TABLE IF NOT EXISTS ${TABLE} (
      job_id TEXT PRIMARY KEY,
      batch_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      started_at TIMESTAMPTZ,
      worker_id TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_${TABLE}_status ON ${TABLE}(status);
    CREATE INDEX IF NOT EXISTS idx_${TABLE}_user_status ON ${TABLE}(user_id, status);
    CREATE INDEX IF NOT EXISTS idx_${TABLE}_batch ON ${TABLE}(batch_id);
    CREATE INDEX IF NOT EXISTS idx_${TABLE}_created ON ${TABLE}(created_at);
  `);
  tableReady = true;
}

/** Enqueues multiple jobs atomically. */
export async function enqueueJobs(jobs: QueueEntry[]): Promise<void> {
  if (!dbEnabled() || jobs.length === 0) return;
  const pool = getPool();
  const client = await pool.connect();
  try {
    await ensureTable(client);
    await client.query("BEGIN");
    for (const job of jobs) {
      await client.query(
        `INSERT INTO ${TABLE} (job_id, batch_id, user_id, status, created_at, started_at, worker_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (job_id) DO NOTHING`,
        [
          job.jobId,
          job.batchId,
          job.userId,
          job.status,
          job.createdAt,
          job.startedAt,
          job.workerId,
        ],
      );
    }
    await client.query("COMMIT");
  } catch (e) {
    await client.query("ROLLBACK");
    throw e;
  } finally {
    client.release();
  }
}

/** Removes a job from the queue after completion/failure. */
export async function removeJob(jobId: string): Promise<void> {
  if (!dbEnabled()) return;
  const pool = getPool();
  const client = await pool.connect();
  try {
    await ensureTable(client);
    await client.query(`DELETE FROM ${TABLE} WHERE job_id = $1`, [jobId]);
  } finally {
    client.release();
  }
}

/** Deletes all queue entries for a batch (cancellation). */
export async function cancelBatchJobs(batchId: string): Promise<void> {
  if (!dbEnabled()) return;
  const pool = getPool();
  const client = await pool.connect();
  try {
    await ensureTable(client);
    await client.query(`DELETE FROM ${TABLE} WHERE batch_id = $1`, [batchId]);
  } finally {
    client.release();
  }
}

export interface ClaimedJob {
  batchId: string;
  jobId: string;
  userId: string;
}

/**
 * Atomically claims the next eligible job, respecting global + per-user
 * concurrency caps and releasing timed-out leases (> 2 minutes).
 */
export async function claimNextJob(
  maxGlobal: number,
  maxPerUser: number,
  workerId: string,
): Promise<ClaimedJob | null> {
  if (!dbEnabled()) return null;

  try {
    return await withTx(async (client) => {
      await ensureTable(client);

      // 1. Release timed-out leases
      await client.query(
        `UPDATE ${TABLE}
         SET status = 'pending', started_at = NULL, worker_id = NULL
         WHERE status = 'dispatched' AND started_at < now() - interval '2 minutes'`,
      );

      // 2. Count active (dispatched) jobs
      const activeRes = await client.query(
        `SELECT user_id, count(*) as cnt FROM ${TABLE} WHERE status = 'dispatched' GROUP BY user_id`,
      );
      let totalInFlight = 0;
      const userInFlight = new Map<string, number>();
      for (const row of activeRes.rows) {
        const uid = row.user_id as string;
        const cnt = parseInt(row.cnt, 10);
        userInFlight.set(uid, cnt);
        totalInFlight += cnt;
      }

      if (totalInFlight >= maxGlobal) return null;

      // 3. Fetch oldest pending jobs
      const pendingRes = await client.query(
        `SELECT job_id, batch_id, user_id FROM ${TABLE}
         WHERE status = 'pending' ORDER BY created_at ASC LIMIT 50`,
      );

      for (const row of pendingRes.rows) {
        const uid = row.user_id as string;
        const userCount = userInFlight.get(uid) ?? 0;
        if (userCount >= maxPerUser) continue;

        // Claim this job
        await client.query(
          `UPDATE ${TABLE} SET status = 'dispatched', started_at = now(), worker_id = $1
           WHERE job_id = $2 AND status = 'pending'`,
          [workerId, row.job_id],
        );

        return {
          batchId: row.batch_id as string,
          jobId: row.job_id as string,
          userId: uid,
        };
      }

      return null;
    });
  } catch (e) {
    console.error("[queue] claimNextJob failed:", e);
    return null;
  }
}

/** Counts pending jobs ahead of a given job (for wait-time estimation). */
export async function countPendingAhead(jobCreatedAt: string): Promise<number> {
  if (!dbEnabled()) return 0;
  const pool = getPool();
  const client = await pool.connect();
  try {
    await ensureTable(client);
    const res = await client.query(
      `SELECT count(*) as cnt FROM ${TABLE} WHERE status = 'pending' AND created_at < $1`,
      [jobCreatedAt],
    );
    return parseInt(res.rows[0].cnt, 10);
  } finally {
    client.release();
  }
}

/** Counts pending jobs ahead for a specific user. */
export async function countPendingAheadForUser(
  userId: string,
  jobCreatedAt: string,
): Promise<number> {
  if (!dbEnabled()) return 0;
  const pool = getPool();
  const client = await pool.connect();
  try {
    await ensureTable(client);
    const res = await client.query(
      `SELECT count(*) as cnt FROM ${TABLE}
       WHERE status = 'pending' AND user_id = $1 AND created_at < $2`,
      [userId, jobCreatedAt],
    );
    return parseInt(res.rows[0].cnt, 10);
  } finally {
    client.release();
  }
}

/** Counts active (dispatched) jobs globally. */
export async function countActiveGlobal(): Promise<number> {
  if (!dbEnabled()) return 0;
  const pool = getPool();
  const client = await pool.connect();
  try {
    await ensureTable(client);
    const res = await client.query(
      `SELECT count(*) as cnt FROM ${TABLE} WHERE status = 'dispatched'`,
    );
    return parseInt(res.rows[0].cnt, 10);
  } finally {
    client.release();
  }
}

/** Counts active (dispatched) jobs for a specific user. */
export async function countActiveForUser(userId: string): Promise<number> {
  if (!dbEnabled()) return 0;
  const pool = getPool();
  const client = await pool.connect();
  try {
    await ensureTable(client);
    const res = await client.query(
      `SELECT count(*) as cnt FROM ${TABLE} WHERE status = 'dispatched' AND user_id = $1`,
      [userId],
    );
    return parseInt(res.rows[0].cnt, 10);
  } finally {
    client.release();
  }
}

/** Gets the queue entry for a specific job (for wait-time estimation). */
export async function getJobEntry(jobId: string): Promise<QueueEntry | null> {
  if (!dbEnabled()) return null;
  const pool = getPool();
  const client = await pool.connect();
  try {
    await ensureTable(client);
    const res = await client.query(`SELECT * FROM ${TABLE} WHERE job_id = $1`, [jobId]);
    if (res.rows.length === 0) return null;
    const r = res.rows[0];
    return {
      jobId: r.job_id,
      batchId: r.batch_id,
      userId: r.user_id,
      status: r.status,
      createdAt: r.created_at,
      startedAt: r.started_at,
      workerId: r.worker_id,
    };
  } finally {
    client.release();
  }
}

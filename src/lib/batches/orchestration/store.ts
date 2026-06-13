import fs from "node:fs";
import path from "node:path";
import type { AvatarJob, Batch } from "./model";

/**
 * Durable store for batch orchestration state.
 * Port of backend/lib/avatar_backend/batches/store{,/firestore,/in_memory}.ex.
 *
 * Persists each batch together with its jobs as one record, so a restart can
 * reconstruct in-flight orchestration (see engine.recoverActiveBatches). File-
 * backed JSON in dev (batches.json under GACHA_DATA_DIR); Firestore doc-per-batch
 * write-through + cold-start hydration when STORE_BACKEND=firestore.
 *
 * Mirrors the other stores: in-memory projection is authoritative per process;
 * this layer is durability + hydration only.
 */

const GACHA_DATA_DIR = process.env.GACHA_DATA_DIR || path.join(process.cwd(), "backend", "tmp", "gacha");

export interface BatchRecord {
  batch: Batch;
  jobs: AvatarJob[];
}

const pending: Promise<void>[] = [];

function filePath(): string {
  return path.join(GACHA_DATA_DIR, "batches.json");
}

function isFirestore(): boolean {
  return process.env.STORE_BACKEND === "firestore";
}

// ---- file backend (whole-collection snapshot) ----

function readFileRecords(): Record<string, BatchRecord> {
  try {
    const p = filePath();
    if (!fs.existsSync(p)) return {};
    const json = JSON.parse(fs.readFileSync(p, "utf8")) as { batches?: Record<string, BatchRecord> };
    return json.batches ?? {};
  } catch {
    return {};
  }
}

function writeFileRecords(records: Record<string, BatchRecord>): void {
  try {
    const p = filePath();
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, JSON.stringify({ batches: records }, null, 2));
  } catch {
    /* best-effort */
  }
}

// ---- Firestore backend (one doc per batch) ----

function bStore() {
  return import("../../firestore/doc-store").then((m) => m.docStore<BatchRecord>("batches"));
}

/**
 * Persists a batch record (write-through). In file mode the whole snapshot is
 * rewritten with this record merged in; in Firestore mode the batch doc is
 * upserted. Always called with the full current batch + jobs.
 */
export function persistRecord(record: BatchRecord): void {
  if (isFirestore()) {
    pending.push(
      (async () => {
        const s = await bStore();
        await s.put(record.batch.id, record, { userId: record.batch.userId, status: record.batch.status });
      })().catch((e) => console.error(`[batches-store] write-through failed for ${record.batch.id}:`, e)),
    );
    return;
  }
  const records = readFileRecords();
  records[record.batch.id] = record;
  writeFileRecords(records);
}

export async function flushBatches(): Promise<void> {
  const inflight = pending.splice(0, pending.length);
  await Promise.allSettled(inflight);
}

/** Loads all persisted batch records (cold-start hydration / recovery). */
export async function loadAllRecords(): Promise<BatchRecord[]> {
  if (isFirestore()) {
    return (await bStore()).loadAll();
  }
  return Object.values(readFileRecords());
}

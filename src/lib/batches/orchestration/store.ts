import fs from "node:fs";
import path from "node:path";
import { GACHA_DATA_DIR } from "../../config";
import { upgradeLegacyCdnUrl } from "../../generation/image-storage";
import { redactJobForPersistence } from "../../generation/job-views";
import { normalizeGenerationMode } from "../../gacha/generation-spec";
import type { AvatarJob, Batch } from "./model";

/**
 * Durable store for batch orchestration state.
 *
 * Persists each batch together with its jobs as one record, so a restart can
 * reconstruct in-flight orchestration (see engine.recoverActiveBatches). File-
 * backed JSON in dev (batches.json under GACHA_DATA_DIR); Firestore doc-per-batch
 * write-through + cold-start hydration when STORE_BACKEND=firestore.
 *
 * Mirrors the other stores: in-memory projection is authoritative per process;
 * this layer is durability + hydration only.
 */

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
    const records = json.batches ?? {};
    let migrated = false;
    for (const record of Object.values(records)) {
      for (const job of record.jobs) {
        const upgraded = upgradeLegacyCdnUrl(job.imageUrl);
        if (upgraded !== job.imageUrl) {
          job.imageUrl = upgraded;
          migrated = true;
        }
        if (job.generationMode == null) {
          job.generationMode = normalizeGenerationMode(null, job.referenceImage);
          migrated = true;
        }
        if (job.characterId === undefined) job.characterId = null;
        if (job.variationId === undefined) job.variationId = null;
        const redacted = redactJobForPersistence(job);
        if (redacted.referenceImage !== job.referenceImage || redacted.referenceStaged !== job.referenceStaged) {
          job.referenceImage = redacted.referenceImage;
          job.referenceStaged = redacted.referenceStaged;
          migrated = true;
        }
      }
    }
    if (migrated) writeFileRecords(records);
    return records;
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
  const redacted: BatchRecord = {
    batch: record.batch,
    jobs: record.jobs.map(redactJobForPersistence),
  };

  if (isFirestore()) {
    pending.push(
      (async () => {
        const s = await bStore();
        await s.put(redacted.batch.id, redacted, {
          userId: redacted.batch.userId,
          status: redacted.batch.status,
        });
      })().catch((e) => console.error(`[batches-store] write-through failed for ${record.batch.id}:`, e)),
    );
    return;
  }
  const records = readFileRecords();
  records[redacted.batch.id] = redacted;
  writeFileRecords(records);
}

export async function flushBatches(): Promise<void> {
  const inflight = pending.splice(0, pending.length);
  await Promise.allSettled(inflight);
}

/** Loads all persisted batch records (cold-start hydration / recovery). */
export async function loadAllRecords(): Promise<BatchRecord[]> {
  if (isFirestore()) {
    const records = await (await bStore()).loadAll();
    for (const record of records) {
      let recordMigrated = false;
      for (const job of record.jobs) {
        const upgraded = upgradeLegacyCdnUrl(job.imageUrl);
        if (upgraded !== job.imageUrl) {
          job.imageUrl = upgraded;
          recordMigrated = true;
        }
      }
      if (recordMigrated) persistRecord(record);
    }
    return records;
  }
  return Object.values(readFileRecords());
}

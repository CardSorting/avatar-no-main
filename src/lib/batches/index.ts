import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { handleAvatar } from "../generation/openrouter";
import { storeAvatarImage } from "../generation/image-storage";
import { broadcast, topics } from "../events/bus";
import { GACHA_DATA_DIR } from "../config";
import { getCollectibleByBatchId, finalize, releaseCollectible } from "../gacha/registry";
import { findCharacter, portraitUrl } from "../gacha/catalog";
import { refundCredits } from "../credits";
import { getBatch as getOrchestratedBatch, listJobs as listOrchestratedJobs } from "./orchestration";
import { flushStores } from "../store";

/**
 * Batch orchestration (image generation jobs).
 * Port of the relevant slice of legacy Elixir batches/*.ex +
 * the avatar.ex generation pipeline (OpenRouter -> ImageStorage -> finalize).
 *
 * Each job runs asynchronously: OpenRouter generates the image, ImageStorage
 * persists it (B2 in prod, local file / passthrough in dev), then the batch's
 * completion callback fires (used by the forge pull to finalize the registry
 * instance and by the reveal page to show the result).
 *
 * Concurrency limits, recovery, and webhooks from the Elixir orchestrator are
 * not yet ported (single-job forge pulls don't need them); see batches/*.ex.
 * The store is in-memory per process — production should use Firestore.
 */

export type JobStatus = "pending" | "running" | "completed" | "failed";
export type BatchStatus = "pending" | "running" | "completed" | "failed";

export interface JobSpec {
  prompt: string;
  model: string;
  gachaTier?: string;
  referenceImage?: string | null;
}

export interface Job {
  spec: JobSpec;
  status: JobStatus;
  imageUrl: string | null;
  error: string | null;
}

export interface Batch {
  id: string;
  userId: string;
  status: BatchStatus;
  jobs: Job[];
  creditCost?: number;
  pullId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateBatchOpts {
  creditCost?: number;
  pullId?: string;
}

// Preserve batches Map across Next.js hot-reloads in development
const globalForBatches = globalThis as unknown as {
  batchesMap?: Map<string, Batch>;
};

const batches = globalForBatches.batchesMap ?? new Map<string, Batch>();

if (process.env.NODE_ENV !== "production") {
  globalForBatches.batchesMap = batches;
}

// ---- persistence store ----
const pending: Promise<void>[] = [];

function filePath(): string {
  return path.join(GACHA_DATA_DIR, "single_batches.json");
}

function isFirestore(): boolean {
  return process.env.STORE_BACKEND === "firestore";
}

function bStore() {
  return import("../firestore/doc-store").then((m) => m.docStore<Batch>("single_batches"));
}

function readFileRecords(): Record<string, Batch> {
  try {
    const p = filePath();
    if (!fs.existsSync(p)) return {};
    const json = JSON.parse(fs.readFileSync(p, "utf8")) as { batches?: Record<string, Batch> };
    return json.batches ?? {};
  } catch {
    return {};
  }
}

function writeFileRecords(records: Record<string, Batch>): void {
  try {
    const p = filePath();
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, JSON.stringify({ batches: records }, null, 2));
  } catch {
    /* best-effort */
  }
}

function persist(batch: Batch): void {
  if (isFirestore()) {
    pending.push(
      (async () => {
        const s = await bStore();
        await s.put(batch.id, batch, { userId: batch.userId, status: batch.status });
      })().catch((e) => console.error(`[single-batches-store] write-through failed for ${batch.id}:`, e)),
    );
    return;
  }
  const records = readFileRecords();
  records[batch.id] = batch;
  writeFileRecords(records);
}

export async function flushLegacyBatches(): Promise<void> {
  const inflight = pending.splice(0, pending.length);
  await Promise.allSettled(inflight);
}

export async function ensureLegacyBatchesHydrated(): Promise<void> {
  if (isFirestore()) {
    const records = await (await bStore()).loadAll();
    for (const b of records) {
      if (!batches.has(b.id)) {
        batches.set(b.id, b);
      }
    }
    return;
  }
  const records = readFileRecords();
  for (const [id, b] of Object.entries(records)) {
    if (!batches.has(id)) {
      batches.set(id, b);
    }
  }
}

// ---- terminal state callback effects ----

async function handleBatchTerminalEffect(batch: Batch): Promise<void> {
  const collectible = getCollectibleByBatchId(batch.id);
  if (!collectible) return;

  const job = batch.jobs[0];
  if (job && job.status === "completed") {
    let imageUrl = job.imageUrl;
    if (!imageUrl) {
      const character = findCharacter(collectible.characterId);
      imageUrl = character ? portraitUrl(character) : null;
    }
    finalize(batch.id, imageUrl);
  } else {
    releaseCollectible(collectible.collectibleId);
    if (batch.creditCost && batch.creditCost > 0) {
      refundCredits(batch.userId, batch.creditCost, batch.pullId ?? batch.id);
    }
  }
  void flushStores();
}

// ---- recovery ----

export async function recoverLegacyBatches(): Promise<{ recovered: number; finalized: number }> {
  let recovered = 0;
  let finalized = 0;

  for (const batch of batches.values()) {
    if (batch.status === "completed" || batch.status === "failed") {
      continue;
    }

    // Reset pending/running batches and resume them.
    batch.status = "pending";
    for (const job of batch.jobs) {
      if (job.status === "running" || job.status === "pending") {
        job.status = "pending";
      }
    }
    persist(batch);

    void runBatch(batch, batch.userId);
    recovered++;
  }

  return { recovered, finalized };
}

function rollUpStatus(jobs: Job[]): BatchStatus {
  if (jobs.some((j) => j.status === "running" || j.status === "pending")) return "running";
  if (jobs.every((j) => j.status === "completed")) return "completed";
  if (jobs.some((j) => j.status === "failed")) return "failed";
  return "pending";
}

/**
 * Creates a batch and kicks off async generation for each job
 * (Batches.create_batch/3 + JobRunner). Returns immediately with a pending
 * batch; jobs complete in the background.
 */
export function createBatch(userId: string, specs: JobSpec[], opts: CreateBatchOpts = {}): Batch {
  const id = `batch_${crypto.randomBytes(8).toString("hex")}`;
  const now = new Date().toISOString();
  const batch: Batch = {
    id,
    userId,
    status: "pending",
    jobs: specs.map((spec) => ({ spec, status: "pending", imageUrl: null, error: null })),
    creditCost: opts.creditCost,
    pullId: opts.pullId,
    createdAt: now,
    updatedAt: now,
  };
  batches.set(id, batch);
  persist(batch);

  // Run jobs asynchronously (fire-and-forget). For forge pulls there is exactly
  // one job; the finalization or refund/release is handled when runBatch completes.
  void runBatch(batch, userId);

  return batch;
}

async function runBatch(batch: Batch, userId: string): Promise<void> {
  // Fan out to both the batch topic and the owner's user topic (Batches +
  // Avatar broadcast/2 in the Elixir app).
  const emit = (event: string, payload: Record<string, unknown>) => {
    broadcast(topics.batch(batch.id), event, payload);
    broadcast(topics.user(userId), event, payload);
  };

  for (const job of batch.jobs) {
    if (job.status === "completed" || job.status === "failed") {
      continue;
    }
    job.status = "running";
    batch.status = "running";
    batch.updatedAt = new Date().toISOString();
    persist(batch);

    const requestId = `${batch.id}_${batch.jobs.indexOf(job)}`;
    emit("generation_started", {
      generationId: requestId,
      batchId: batch.id,
      model: job.spec.model,
    });
    try {
      const gen = await handleAvatar({
        action: "generate",
        prompt: job.spec.prompt,
        model: job.spec.model,
        referenceImage: job.spec.referenceImage ?? null,
      });

      if (!gen.ok) {
        job.status = "failed";
        job.error = gen.error;
        emit("generation_failed", { generationId: requestId, batchId: batch.id, error: gen.error });
        persist(batch);
        continue;
      }

      const stored = await storeAvatarImage(gen.imageUrl, userId, requestId);
      if (!stored.ok) {
        job.status = "failed";
        job.error = stored.error;
        emit("generation_failed", { generationId: requestId, batchId: batch.id, error: stored.error });
        persist(batch);
        continue;
      }

      job.status = "completed";
      job.imageUrl = stored.url;
      emit("generation_completed", {
        generationId: requestId,
        batchId: batch.id,
        imageUrl: stored.url,
      });
      persist(batch);
    } catch (e) {
      job.status = "failed";
      job.error = String(e);
      emit("generation_failed", { generationId: requestId, batchId: batch.id, error: String(e) });
      persist(batch);
    }
  }

  batch.status = rollUpStatus(batch.jobs);
  batch.updatedAt = new Date().toISOString();
  persist(batch);

  // Terminal batch state (Batches.broadcast_progress -> "batch_progress").
  emit("batch_progress", {
    batchId: batch.id,
    status: batch.status,
    completed: batch.jobs.filter((j) => j.status === "completed").length,
    total: batch.jobs.length,
  });

  await handleBatchTerminalEffect(batch);
}

export function getBatch(id: string): Batch | undefined {
  const b = batches.get(id);
  if (b) return b;

  const ob = getOrchestratedBatch(id);
  if (ob) {
    const ojobs = listOrchestratedJobs(id);
    return {
      id: ob.id,
      userId: ob.userId,
      status: (ob.status === "running" ? "running" : ob.status === "completed" ? "completed" : ob.status === "failed" ? "failed" : "pending") as any,
      creditCost: ob.creditCost,
      pullId: ob.pullId,
      createdAt: ob.createdAt,
      updatedAt: ob.updatedAt,
      jobs: ojobs.map((j) => ({
        spec: {
          prompt: j.prompt,
          model: j.model ?? "",
          gachaTier: j.gachaTier ?? undefined,
          referenceImage: j.referenceImage
        },
        status: (j.status === "dispatched" || j.status === "running" ? "running" : j.status === "waiting" || j.status === "pending" ? "pending" : j.status === "completed" ? "completed" : "failed") as any,
        imageUrl: j.imageUrl,
        error: j.error
      }))
    };
  }
  return undefined;
}

/** Credit cost for an avatar action + model (Avatar.credit_cost/2). */
export function creditCost(action: "generate" | "edit" = "generate", model: string | null = null): number {
  if (action === "edit") return 2;
  if (model === "google/nano-banana-2-hd") return 20;
  return 10;
}

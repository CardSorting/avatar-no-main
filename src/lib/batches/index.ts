import crypto from "node:crypto";
import { handleAvatar } from "../generation/openrouter";
import { storeAvatarImage } from "../generation/image-storage";
import { broadcast, topics } from "../events/bus";

/**
 * Batch orchestration (image generation jobs).
 * Port of the relevant slice of backend/lib/avatar_backend/batches/*.ex +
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
  createdAt: string;
  updatedAt: string;
}

export interface CreateBatchOpts {
  /** Fires once when the (single-job) batch reaches a terminal state. */
  onComplete?: (result: { ok: true; imageUrl: string | null } | { ok: false; error: string }) => void;
}

const batches = new Map<string, Batch>();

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
    createdAt: now,
    updatedAt: now,
  };
  batches.set(id, batch);

  // Run jobs asynchronously (fire-and-forget). For forge pulls there is exactly
  // one job; the onComplete callback finalizes the registry instance.
  void runBatch(batch, userId, opts);

  return batch;
}

async function runBatch(batch: Batch, userId: string, opts: CreateBatchOpts): Promise<void> {
  // Fan out to both the batch topic and the owner's user topic (Batches +
  // Avatar broadcast/2 in the Elixir app).
  const emit = (event: string, payload: Record<string, unknown>) => {
    broadcast(topics.batch(batch.id), event, payload);
    broadcast(topics.user(userId), event, payload);
  };

  for (const job of batch.jobs) {
    job.status = "running";
    batch.status = "running";
    batch.updatedAt = new Date().toISOString();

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
        continue;
      }

      const stored = await storeAvatarImage(gen.imageUrl, userId, requestId);
      if (!stored.ok) {
        job.status = "failed";
        job.error = stored.error;
        emit("generation_failed", { generationId: requestId, batchId: batch.id, error: stored.error });
        continue;
      }

      job.status = "completed";
      job.imageUrl = stored.url;
      emit("generation_completed", {
        generationId: requestId,
        batchId: batch.id,
        imageUrl: stored.url,
      });
    } catch (e) {
      job.status = "failed";
      job.error = String(e);
      emit("generation_failed", { generationId: requestId, batchId: batch.id, error: String(e) });
    }
  }

  batch.status = rollUpStatus(batch.jobs);
  batch.updatedAt = new Date().toISOString();

  // Terminal batch state (Batches.broadcast_progress -> "batch_progress").
  emit("batch_progress", {
    batchId: batch.id,
    status: batch.status,
    completed: batch.jobs.filter((j) => j.status === "completed").length,
    total: batch.jobs.length,
  });

  // Single-job completion callback (forge pull finalize / refund).
  if (opts.onComplete) {
    const job = batch.jobs[0];
    if (job && job.status === "completed") {
      opts.onComplete({ ok: true, imageUrl: job.imageUrl });
    } else {
      opts.onComplete({ ok: false, error: job?.error ?? "generation_failed" });
    }
  }
}

export function getBatch(id: string): Batch | undefined {
  return batches.get(id);
}

/** Credit cost for an avatar action + model (Avatar.credit_cost/2). */
export function creditCost(action: "generate" | "edit" = "generate", model: string | null = null): number {
  if (action === "edit") return 2;
  if (model === "google/nano-banana-2-hd") return 20;
  return 10;
}

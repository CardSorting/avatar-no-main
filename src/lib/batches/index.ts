import { 
  getBatch as getOrchestratedBatch, 
  listJobs as listOrchestratedJobs,
} from "./orchestration/engine";
import { createBatch as createOrchestratedBatch } from "./orchestration/index";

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

/** Legacy recovery/persistence functions are now no-ops as all batches use unified orchestration. */
export async function flushLegacyBatches(): Promise<void> {}

export async function ensureLegacyBatchesHydrated(): Promise<void> {}

export async function recoverLegacyBatches(): Promise<{ recovered: number; finalized: number }> {
  return { recovered: 0, finalized: 0 };
}

/**
 * Creates a batch by delegating to the unified orchestration engine.
 */
export function createBatch(userId: string, specs: JobSpec[], opts: CreateBatchOpts = {}): Batch {
  const result = createOrchestratedBatch(
    userId,
    specs.map((s) => ({
      prompt: s.prompt,
      model: s.model,
      referenceImage: s.referenceImage,
      gachaTier: s.gachaTier,
    })),
    opts
  );
  if (!result.ok) {
    throw new Error(result.error);
  }
  const ob = result.batch;
  const ojobs = listOrchestratedJobs(ob.id);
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
        referenceImage: j.referenceImage,
      },
      status: (j.status === "dispatched" || j.status === "running" ? "running" : j.status === "waiting" || j.status === "pending" ? "pending" : j.status === "completed" ? "completed" : "failed") as any,
      imageUrl: j.imageUrl,
      error: j.error,
    })),
  };
}

/**
 * Retrieves a batch from the unified orchestration engine and maps it to the legacy format.
 */
export function getBatch(id: string): Batch | undefined {
  const ob = getOrchestratedBatch(id);
  if (!ob) return undefined;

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
        referenceImage: j.referenceImage,
      },
      status: (j.status === "dispatched" || j.status === "running" ? "running" : j.status === "waiting" || j.status === "pending" ? "pending" : j.status === "completed" ? "completed" : "failed") as any,
      imageUrl: j.imageUrl,
      error: j.error,
    })),
  };
}

/** Credit cost for an avatar action + model (Avatar.credit_cost/2). */
export function creditCost(action: "generate" | "edit" = "generate", model: string | null = null): number {
  if (action === "edit") return 2;
  if (model === "google/nano-banana-2-hd") return 20;
  return 10;
}

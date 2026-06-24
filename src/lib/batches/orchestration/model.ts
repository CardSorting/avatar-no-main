/**
 * Batch + job data model and quota limits for multi-job orchestration.
 */

export type JobStatus =
  | "waiting" // blocked on a parent job (tiered edits)
  | "pending" // ready to dispatch
  | "dispatched" // handed to a worker, occupies a concurrency slot
  | "running"
  | "completed"
  | "failed"
  | "cancelled";

export type JobKind = "base" | "edit";

/** OpenRouter dispatch mode for this job. */
export type GenerationMode = "text_to_image" | "image_to_image";

export interface AvatarJob {
  id: string;
  batchId: string;
  userId: string;
  status: JobStatus;
  kind: JobKind;
  prompt: string;
  model: string | null;
  referenceImage: string | null;
  generationMode: GenerationMode | null;
  characterId: string | null;
  variationId: string | null;
  imageUrl: string | null;
  error: string | null;
  parentJobId: string | null;
  collectionId: string | null;
  styleId: string | null;
  styleTier: number | null;
  gachaTier: string | null;
  attempts: number;
  createdAt: string;
  updatedAt: string;
}

export type BatchStatus = "pending" | "running" | "completed" | "failed" | "cancelled";

export interface Batch {
  id: string;
  userId: string;
  status: BatchStatus;
  totalJobs: number;
  completedJobs: number;
  failedJobs: number;
  cancelledJobs: number;
  webhookUrl: string | null;
  creditCost?: number;
  pullId?: string;
  createdAt: string;
  updatedAt: string;
}

const TERMINAL: JobStatus[] = ["completed", "failed", "cancelled"];

export function jobTerminal(job: AvatarJob): boolean {
  return TERMINAL.includes(job.status);
}

export function jobInFlight(job: AvatarJob): boolean {
  return job.status === "dispatched" || job.status === "running";
}

export function batchProgress(b: Batch): number {
  if (b.totalJobs === 0) return 1.0;
  const finished = b.completedJobs + b.failedJobs + b.cancelledJobs;
  return Math.round((finished / b.totalJobs) * 10000) / 10000;
}

export function batchFinished(b: Batch): boolean {
  return b.completedJobs + b.failedJobs + b.cancelledJobs >= b.totalJobs;
}

export function jobToMap(job: AvatarJob): Record<string, unknown> {
  return {
    id: job.id,
    batchId: job.batchId,
    status: job.status,
    kind: job.kind,
    prompt: job.prompt,
    model: job.model,
    referenceImage: null, // never leak reference image bytes/URLs in payloads
    generationMode: job.generationMode,
    characterId: job.characterId,
    variationId: job.variationId,
    imageUrl: job.imageUrl,
    error: job.error,
    parentJobId: job.parentJobId,
    collectionId: job.collectionId,
    styleId: job.styleId,
    styleTier: job.styleTier,
    gachaTier: job.gachaTier,
    attempts: job.attempts,
    updatedAt: job.updatedAt,
  };
}

export function batchToMap(b: Batch): Record<string, unknown> {
  return {
    id: b.id,
    userId: b.userId,
    status: b.status,
    totalJobs: b.totalJobs,
    completedJobs: b.completedJobs,
    failedJobs: b.failedJobs,
    cancelledJobs: b.cancelledJobs,
    webhookUrl: b.webhookUrl,
    creditCost: b.creditCost,
    pullId: b.pullId,
    progress: batchProgress(b),
    createdAt: b.createdAt,
    updatedAt: b.updatedAt,
  };
}

// ---- limits (Batches.Limits) ----

export interface BatchLimits {
  maxJobsPerBatch: number;
  maxCollectionTiers: number;
  maxEditsPerTier: number;
  maxPromptChars: number;
  maxGlobalConcurrency: number;
  maxPerUserConcurrency: number;
}

export function batchLimits(): BatchLimits {
  const num = (env: string | undefined, def: number) => {
    const n = Number(env);
    return Number.isFinite(n) && n > 0 ? n : def;
  };
  return {
  // Defaults sized for one full gacha category (~110 tier-1 archetypes × 3 tiers + base ≈ 331 jobs).
    maxJobsPerBatch: num(process.env.BATCH_MAX_JOBS_PER_BATCH, 400),
    maxCollectionTiers: num(process.env.BATCH_MAX_COLLECTION_TIERS, 8),
    maxEditsPerTier: num(process.env.BATCH_MAX_EDITS_PER_TIER, 128),
    maxPromptChars: num(process.env.BATCH_MAX_PROMPT_CHARS, 4000),
    maxGlobalConcurrency: num(process.env.BATCH_MAX_GLOBAL_CONCURRENCY, 100),
    maxPerUserConcurrency: num(process.env.BATCH_MAX_PER_USER_CONCURRENCY, 5),
  };
}

/** Credit cost for an avatar action + model (Avatar.credit_cost/2). */
export function creditCost(action: "generate" | "edit" = "generate", model: string | null = null): number {
  if (action === "edit") return 2;
  if (model === "google/nano-banana-2-hd") return 20;
  return 10;
}

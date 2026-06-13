import { startBatch, type JobSpec, type StartBatchResult } from "./engine";
import { batchLimits } from "./model";

/**
 * Public batch-construction API.
 * Ports the batch-building surface of backend/lib/avatar_backend/batches.ex
 * (create_batch / collection batches) on top of the orchestration engine.
 *
 * Two builders:
 *   - createBatch: a flat list of independent generation jobs.
 *   - createCollectionBatch: one base render + N tiered style edits. Each edit
 *     waits for the base to complete and inherits its image as the reference,
 *     reproducing the Elixir parent→child tier tree.
 */

export type CreateResult =
  | StartBatchResult
  | { ok: false; error: string };

export interface BatchSpecInput {
  prompt: string;
  model?: string | null;
}

/** Flat multi-job batch (Batches.create_batch/3). */
export function createBatch(
  userId: string,
  specs: BatchSpecInput[],
  opts: { webhookUrl?: string | null } = {},
): CreateResult {
  const limits = batchLimits();
  if (specs.length === 0) return { ok: false, error: "empty_batch" };
  if (specs.length > limits.maxJobsPerBatch) return { ok: false, error: "too_many_jobs" };

  for (const s of specs) {
    if (!s.prompt || s.prompt.trim() === "") return { ok: false, error: "empty_prompt" };
    if (s.prompt.length > limits.maxPromptChars) return { ok: false, error: "prompt_too_long" };
  }

  const jobSpecs: JobSpec[] = specs.map((s) => ({
    prompt: s.prompt,
    model: s.model ?? null,
    kind: "base",
  }));
  return startBatch(userId, jobSpecs, opts);
}

export interface CollectionTierInput {
  /** Style edits in this tier. */
  edits: Array<{ prompt: string; styleId?: string | null; model?: string | null }>;
}

export interface CollectionBatchInput {
  basePrompt: string;
  baseModel?: string | null;
  collectionId?: string | null;
  tiers: CollectionTierInput[];
  webhookUrl?: string | null;
}

/**
 * One base render + tiered style edits (collection batch). Each tier's edits
 * depend on the base job; they activate to pending (with the base image as
 * reference) only when the base completes — exactly the Elixir tier tree.
 */
export function createCollectionBatch(userId: string, input: CollectionBatchInput): CreateResult {
  const limits = batchLimits();
  if (!input.basePrompt || input.basePrompt.trim() === "") return { ok: false, error: "empty_prompt" };
  if (input.tiers.length > limits.maxCollectionTiers) return { ok: false, error: "too_many_tiers" };

  const baseRef = "base";
  const specs: JobSpec[] = [
    {
      ref: baseRef,
      prompt: input.basePrompt,
      model: input.baseModel ?? null,
      kind: "base",
      collectionId: input.collectionId ?? null,
    },
  ];

  for (let idx = 0; idx < input.tiers.length; idx++) {
    const tier = input.tiers[idx];
    const tierNum = idx + 1;
    if (tier.edits.length > limits.maxEditsPerTier) return { ok: false, error: "too_many_edits_per_tier" };
    for (const edit of tier.edits) {
      specs.push({
        prompt: edit.prompt,
        model: edit.model ?? null,
        kind: "edit",
        parentRef: baseRef,
        collectionId: input.collectionId ?? null,
        styleId: edit.styleId ?? null,
        styleTier: tierNum,
      });
    }
  }

  if (specs.length > limits.maxJobsPerBatch) return { ok: false, error: "too_many_jobs" };
  for (const s of specs) {
    if (s.prompt.length > limits.maxPromptChars) return { ok: false, error: "prompt_too_long" };
  }

  return startBatch(userId, specs, { webhookUrl: input.webhookUrl ?? null });
}

export { getBatch, listJobs, batchDetail, cancelBatch, report, schedulerStats } from "./engine";
export { batchLimits } from "./model";

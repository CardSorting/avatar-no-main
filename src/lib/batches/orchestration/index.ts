import { startBatch, type JobSpec, type StartBatchResult, type StartBatchOpts } from "./engine";
import { batchLimits } from "./model";
import { coerceJobGenerationFields } from "../../gacha/generation-spec";
import { sanitizeProgramJobSpecPreview } from "../../generation/avatar-generation-gateway";
import { expand, type ProgramJobSpec, type ExpandOpts } from "./programmatic";

/**
 * Public batch-construction API.
 * Ports the batch-building surface of legacy Elixir batches.ex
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
  referenceImage?: string | null;
  generationMode?: import("./model").GenerationMode | null;
  characterId?: string | null;
  variationId?: string | null;
  gachaTier?: string | null;
}

/** Flat multi-job batch (Batches.create_batch/3). */
export function createBatch(
  userId: string,
  specs: BatchSpecInput[],
  opts: StartBatchOpts = {},
): CreateResult {
  const limits = batchLimits();
  if (specs.length === 0) return { ok: false, error: "empty_batch" };
  if (specs.length > limits.maxJobsPerBatch) return { ok: false, error: "too_many_jobs" };

  for (const s of specs) {
    if (!s.prompt || s.prompt.trim() === "") return { ok: false, error: "empty_prompt" };
    if (s.prompt.length > limits.maxPromptChars) return { ok: false, error: "prompt_too_long" };
  }

  const jobSpecs: JobSpec[] = specs.map((s) => {
    const gen = coerceJobGenerationFields(s);
    return {
      prompt: gen.prompt,
      model: s.model ?? null,
      kind: "base",
      referenceImage: gen.referenceImage,
      generationMode: gen.generationMode,
      characterId: s.characterId ?? null,
      variationId: s.variationId ?? null,
      gachaTier: s.gachaTier ?? null,
    };
  });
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

// ---- programmatic generation (Batches.create_programmatic_batch / preview) ----

function expandOptsFromLimits(): ExpandOpts {
  const l = batchLimits();
  return {
    maxJobs: l.maxJobsPerBatch,
    maxPromptChars: l.maxPromptChars,
    maxCollectionTiers: l.maxCollectionTiers,
    maxEditsPerTier: l.maxEditsPerTier,
  };
}

/**
 * Converts expanded program specs (a base prompt + flat style edits carrying
 * tier/parentStyleId) into engine JobSpecs with ref/parentRef links so the
 * orchestration tier tree activates correctly. Each base render is one job;
 * each style edit becomes a child whose parent is either the base (tier 1 / no
 * parent) or another edit referenced by its style id.
 */
function programSpecsToJobSpecs(specs: ProgramJobSpec[]): JobSpec[] {
  const jobSpecs: JobSpec[] = [];
  specs.forEach((spec, i) => {
    const baseRef = `base_${i}`;
    jobSpecs.push({ ref: baseRef, prompt: spec.prompt, model: spec.model, kind: "base", referenceImage: spec.referenceImage });
    for (const edit of spec.styleEdits) {
      // A child edit's parent is its parentStyleId (namespaced to this avatar)
      // when set, else the base render for this avatar.
      const parentRef = edit.parentStyleId ? `edit_${i}_${edit.parentStyleId}` : baseRef;
      jobSpecs.push({
        ref: `edit_${i}_${edit.id}`,
        prompt: edit.prompt,
        model: edit.model,
        kind: "edit",
        parentRef,
        styleId: edit.id,
        styleTier: edit.tier ?? 1,
      });
    }
  });
  return jobSpecs;
}

/**
 * Expands a declarative generation program and starts a batch
 * (Batches.create_programmatic_batch/3). Returns the expander error verbatim on
 * invalid programs. Procedural (LLM-backed) recipes return procedural_unsupported.
 */
export function createProgrammaticBatch(
  userId: string,
  program: unknown,
  opts: { webhookUrl?: string | null } = {},
): CreateResult {
  const expanded = expand(program, expandOptsFromLimits());
  if (!expanded.ok) return { ok: false, error: expanded.error };
  const jobSpecs = programSpecsToJobSpecs(expanded.specs);
  if (jobSpecs.length === 0) return { ok: false, error: "empty_batch" };
  return startBatch(userId, jobSpecs, opts);
}

/**
 * Dry-run expansion without dispatching (Batches.preview_programmatic_batch).
 * Returns the total job count, a collection summary, and a sample of specs.
 */
export function previewProgrammaticBatch(
  program: unknown,
  sampleLimit = 10,
): { ok: true; totalJobs: number; collectionSummary: Record<string, unknown>; sampleJobs: ReturnType<typeof sanitizeProgramJobSpecPreview>[] } | { ok: false; error: string } {
  const expanded = expand(program, expandOptsFromLimits());
  if (!expanded.ok) return { ok: false, error: expanded.error };
  const specs = expanded.specs;
  const totalJobs = specs.reduce((acc, s) => acc + 1 + s.styleEdits.length, 0);

  const tierCounts: Record<number, number> = {};
  let totalEdits = 0;
  let maxEditsPerAvatar = 0;
  for (const s of specs) {
    maxEditsPerAvatar = Math.max(maxEditsPerAvatar, s.styleEdits.length);
    for (const e of s.styleEdits) {
      totalEdits++;
      const t = e.tier ?? 1;
      tierCounts[t] = (tierCounts[t] ?? 0) + 1;
    }
  }
  const collectionSummary = {
    totalEdits,
    maxTier: Math.max(0, ...Object.keys(tierCounts).map(Number)),
    tiers: tierCounts,
    editsPerAvatar: maxEditsPerAvatar,
    jobsPerAvatar: 1 + maxEditsPerAvatar,
  };

  return { ok: true, totalJobs, collectionSummary, sampleJobs: specs.slice(0, Math.max(sampleLimit, 0)).map(sanitizeProgramJobSpecPreview) };
}

export { getBatch, listPublicJobs, listJobs, batchDetail, cancelBatch, schedulerStats, recoverActiveBatches, resetEngine } from "./engine";
export { flushBatches } from "./store";
export { batchLimits, creditCost } from "./model";
export { expand } from "./programmatic";

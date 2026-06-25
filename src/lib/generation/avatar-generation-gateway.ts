/**
 * Avatar generation gateway — single entry for validation, dispatch, and privacy.
 *
 * Industry pattern: one facade in front of provider adapters (OpenRouter, Admin API)
 * with a spec factory for catalog pulls and privacy projections for persistence/SSE.
 */

import type { AvatarJob } from "../batches/orchestration/model";
import type { ProgramJobSpec } from "../batches/orchestration/programmatic";
import {
  coerceJobGenerationFields,
  validateGenerationSpec,
  type GenerationMode,
  type JobGenerationFields,
} from "../gacha/generation-spec";
import { handleAvatar, normalizeModel, type AvatarPayload, type GenResult } from "./openrouter";
import { runBatchJobGeneration } from "./generation-dispatch";

export type { GenerationMode, JobGenerationFields };
export { toPublicJobView, toPublicBatchView, redactJobForPersistence, rehydrateJobReference, activateChildJobPatch } from "./job-views";

export interface BatchJobsView {
  jobs: Map<string, AvatarJob>;
}

/** Pre-dispatch gate — returns an error code or null when safe to proceed. */
export function validateBeforeDispatch(fields: JobGenerationFields): string | null {
  return validateGenerationSpec(fields);
}

/** Validates every job spec before a batch is created (fail-fast at ingress). */
export function validateJobSpecsForBatch(
  specs: Array<{
    prompt: string;
    referenceImage?: string | null;
    generationMode?: GenerationMode | null;
  }>,
): string | null {
  for (const spec of specs) {
    const err = validateBeforeDispatch(coerceJobGenerationFields(spec));
    if (err) return err;
  }
  return null;
}

export interface SyncGenerateInput {
  action: "generate";
  prompt: string;
  model?: string | null;
  referenceImage?: string | null;
  generationMode?: GenerationMode | null;
}

export interface SyncEditInput {
  action: "edit";
  instruction: string;
  base64Image: string;
  model?: string | null;
}

export type SyncAvatarInput = SyncGenerateInput | SyncEditInput;

/**
 * Synchronous avatar generation (/api/avatar) — validates spec invariants before
 * any provider call.
 */
export async function executeSyncAvatarGeneration(input: SyncAvatarInput): Promise<GenResult> {
  const model = normalizeModel(input.model);

  if (input.action === "edit") {
    return handleAvatar({
      action: "edit",
      instruction: input.instruction,
      base64Image: input.base64Image,
      model,
    });
  }

  const fields = coerceJobGenerationFields({
    prompt: input.prompt,
    referenceImage: input.referenceImage,
    generationMode: input.generationMode,
  });
  const specError = validateBeforeDispatch(fields);
  if (specError) return { ok: false, error: specError };

  const payload: AvatarPayload = {
    action: "generate",
    prompt: fields.prompt,
    model,
    referenceImage: fields.referenceImage,
    generationMode: fields.generationMode,
  };
  return handleAvatar(payload);
}

/** Batch orchestration dispatch — routes through provider selection layer. */
export async function executeBatchJobGeneration(
  state: BatchJobsView,
  job: AvatarJob,
  requestId: string,
): Promise<GenResult> {
  const fields = coerceJobGenerationFields({
    prompt: job.prompt,
    referenceImage: job.referenceImage,
    generationMode: job.generationMode,
  });
  const specError = validateBeforeDispatch(fields);
  if (specError) return { ok: false, error: specError };

  return runBatchJobGeneration(state, { ...job, ...fields }, requestId);
}

/** Preview API projection — never returns reference bytes. */
export function sanitizeProgramJobSpecPreview(spec: ProgramJobSpec): {
  prompt: string;
  model: string | null;
  hasReferenceImage: boolean;
  styleEditCount: number;
} {
  return {
    prompt: spec.prompt,
    model: spec.model,
    hasReferenceImage: Boolean(spec.referenceImage),
    styleEditCount: spec.styleEdits.length,
  };
}

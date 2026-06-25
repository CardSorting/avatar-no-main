/**
 * Job privacy layer — separates in-memory dispatch state from durable and
 * client-visible projections (Stripe-style: never persist secrets in the event log).
 */

import { findCharacter } from "../gacha/catalog";
import { resolvePullGenerationSpec } from "../gacha/generation-spec";
import type { AvatarJob } from "../batches/orchestration/model";

/** Client / SSE / webhook safe job shape — reference bytes never included. */
export function toPublicJobView(job: AvatarJob): Record<string, unknown> {
  return {
    id: job.id,
    batchId: job.batchId,
    status: job.status,
    kind: job.kind,
    prompt: job.prompt,
    model: job.model,
    referenceImage: null,
    hasReferenceImage: Boolean(job.referenceImage),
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

function isInlineReference(ref: string | null | undefined): boolean {
  return typeof ref === "string" && ref.startsWith("data:");
}

/**
 * Strips inline catalog reference bytes before durable persistence.
 * CDN/http parent outputs are kept so tiered edits can recover without re-generation.
 */
export function redactJobForPersistence(job: AvatarJob): AvatarJob {
  if (!isInlineReference(job.referenceImage)) return job;
  return { ...job, referenceImage: null, referenceStaged: true };
}

/**
 * Rehydrates catalog reference bytes stripped at persist time (forge pulls).
 */
export function rehydrateJobReference(job: AvatarJob): AvatarJob {
  if (job.referenceImage) return job;
  if (!job.referenceStaged || !job.characterId || !job.variationId) return job;

  const character = findCharacter(job.characterId);
  const variation = character?.variations.find((v) => v.id === job.variationId);
  if (!character || !variation) return job;

  const spec = resolvePullGenerationSpec(character, variation);
  if ("error" in spec) return job;

  return {
    ...job,
    referenceImage: spec.referenceImage,
    generationMode: spec.mode,
    referenceStaged: false,
  };
}

/** Patch applied when a parent job completes and activates waiting edit children. */
export function activateChildJobPatch(parentImageUrl: string): Pick<
  AvatarJob,
  "status" | "referenceImage" | "generationMode"
> {
  return {
    status: "pending",
    referenceImage: parentImageUrl,
    generationMode: "image_to_image",
  };
}

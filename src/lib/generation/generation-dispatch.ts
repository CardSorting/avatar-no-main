/**
 * Routes generation requests: Admin API for collection bases, Gemini for batch edits.
 */

import type { AvatarJob } from "../batches/orchestration/model";
import { DEFAULT_MODEL, handleAvatar, type GenResult } from "./openrouter";
import { generateAdminImage, nextAdminModel } from "./admin-generation";

const GEMINI_EDIT_MODEL =
  process.env.GEMINI_EDIT_MODEL?.trim() || process.env.BATCH_EDIT_MODEL?.trim() || DEFAULT_MODEL;

interface BatchJobsView {
  jobs: Map<string, AvatarJob>;
}

/** Base render that fans out into tiered edit jobs (collection batch). */
export function isCollectionStyleBase(state: BatchJobsView, job: AvatarJob): boolean {
  if (job.kind !== "base" || job.referenceImage) return false;
  return [...state.jobs.values()].some((j) => j.parentJobId === job.id && j.kind === "edit");
}

export function generationProviderLabel(
  state: BatchJobsView,
  job: AvatarJob,
): "admin-base" | "gemini-edit" | "openrouter" {
  if (job.kind === "edit") return "gemini-edit";
  if (isCollectionStyleBase(state, job)) return "admin-base";
  return "openrouter";
}

export async function runBatchJobGeneration(
  state: BatchJobsView,
  job: AvatarJob,
  requestId: string,
): Promise<GenResult> {
  if (job.kind === "edit") {
    return handleAvatar({
      action: "generate",
      prompt: job.prompt,
      model: GEMINI_EDIT_MODEL,
      referenceImage: job.referenceImage,
      generationMode: "image_to_image",
    });
  }

  if (isCollectionStyleBase(state, job)) {
    const modelId = nextAdminModel();
    return generateAdminImage({
      prompt: job.prompt,
      modelId,
      aspectRatio: "1:1",
      idempotencyKey: requestId.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 120),
    });
  }

  return handleAvatar({
    action: "generate",
    prompt: job.prompt,
    model: job.model ?? undefined,
    referenceImage: job.referenceImage,
    generationMode: job.generationMode ?? undefined,
  });
}

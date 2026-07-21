/**
 * Routes generation requests: Admin API for collection bases, Gemini for batch edits.
 *
 * @internal Import only from avatar-generation-gateway.ts in application code.
 */

import type { AvatarJob } from "../batches/orchestration/model";
import { DEFAULT_MODEL, handleAvatar, type GenResult } from "./openrouter";
import { generateAdminImage } from "./admin-generation";

const EDIT_MODEL =
  process.env.COLLECTION_EDIT_MODEL?.trim() ||
  process.env.GEMINI_EDIT_MODEL?.trim() ||
  process.env.BATCH_EDIT_MODEL?.trim() ||
  "google/gemini-2.5-flash-image";

const COLLECTION_BASE_MODEL =
  process.env.COLLECTION_BASE_MODEL?.trim() || "google/gemini-2.5-flash-image";

const COLLECTION_KLEIN_DEFAULTS = {
  steps: 25,
  cfg: 3.5,
  scheduler: "FlowMatchEuler",
} as const;

function collectionBaseAdminParams(modelId: string) {
  if (
    modelId === "flux-2-klein-9b" ||
    modelId === "klein" ||
    modelId === "anima" ||
    modelId === "fwaun" ||
    modelId === "kiwimix"
  ) {
    return COLLECTION_KLEIN_DEFAULTS;
  }
  return {};
}

const COLLECTION_BASE_NEGATIVE =
  process.env.COLLECTION_BASE_NEGATIVE?.trim() ||
  "full body, wide shot, bust sculpture, figurine, statue, pedestal, mannequin, heavy costume, armor, pauldrons, horns, crown, busy background, watermark, text, low quality, blurry face";

interface BatchJobsView {
  jobs: Map<string, AvatarJob>;
}

function orchestrationMockEnabled(): boolean {
  return process.env.OPENROUTER_MOCK === "1";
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
      model: EDIT_MODEL,
      referenceImage: job.referenceImage,
      generationMode: "image_to_image",
    });
  }

  if (isCollectionStyleBase(state, job)) {
    if (orchestrationMockEnabled()) {
      return handleAvatar({
        action: "generate",
        prompt: job.prompt,
        model: COLLECTION_BASE_MODEL,
        generationMode: "text_to_image",
      });
    }
    return generateAdminImage({
      prompt: job.prompt,
      modelId: COLLECTION_BASE_MODEL,
      aspectRatio: "1:1",
      negativePrompt: COLLECTION_BASE_NEGATIVE,
      idempotencyKey: requestId.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 120),
      ...collectionBaseAdminParams(COLLECTION_BASE_MODEL),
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

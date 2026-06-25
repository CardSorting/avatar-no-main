/**
 * Script-only generation facade (ops tooling, portrait cron).
 *
 * Mirrors production gateway validation without batch orchestration.
 * Import from here in scripts/ — not openrouter.ts or admin-generation.ts.
 */

import { coerceJobGenerationFields, type GenerationMode } from "../gacha/generation-spec";
import { executeSyncAvatarGeneration, validateBeforeDispatch } from "./avatar-generation-gateway";
import { generateAdminImage, type AdminGenerateInput } from "./admin-generation";
import type { GenResult } from "./openrouter";

export interface ValidatedImageEditInput {
  prompt: string;
  model?: string | null;
  referenceImage: string;
  generationMode?: GenerationMode | null;
}

/** Collection portrait edit stage — validated img2img through the gateway. */
export async function executeValidatedImageEdit(input: ValidatedImageEditInput): Promise<GenResult> {
  return executeSyncAvatarGeneration({
    action: "generate",
    prompt: input.prompt,
    model: input.model,
    referenceImage: input.referenceImage,
    generationMode: input.generationMode ?? "image_to_image",
  });
}

/** Admin API base render for collection portrait scripts. */
export async function executeCollectionBaseRender(input: AdminGenerateInput): Promise<GenResult> {
  if (process.env.OPENROUTER_MOCK === "1") {
    const fields = coerceJobGenerationFields({
      prompt: input.prompt,
      referenceImage: null,
      generationMode: "text_to_image",
    });
    const specError = validateBeforeDispatch(fields);
    if (specError) return { ok: false, error: specError };
    return executeSyncAvatarGeneration({
      action: "generate",
      prompt: fields.prompt,
      model: input.modelId,
      generationMode: "text_to_image",
    });
  }
  return generateAdminImage(input);
}

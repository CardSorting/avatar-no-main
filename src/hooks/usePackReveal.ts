"use client";

import { useImagePreload } from "@/hooks/useImagePreload";
import { useLinkPreload } from "@/hooks/useLinkPreload";
import { useRevealCountdown } from "@/hooks/useRevealCountdown";
import { useBatchGeneration, type BatchGenerationView } from "@/hooks/useBatchGeneration";
import { shouldPreloadRevealImage } from "@/lib/batches/client/preload-policy";
import {
  derivePackRevealPhase,
  packRevealStatusLabel,
  type PackRevealPhase,
} from "@/lib/batches/client/stream-events";

export interface UsePackRevealOptions {
  batchId: string | null;
  initialStatus: string;
  initialImageUrl: string | null;
  initialEstimatedWaitTime: number | null;
  initialProgress?: number | null;
  referenceImageUrl: string | null;
  opened: boolean;
  reducedMotion?: boolean;
  imageRenderFailed?: boolean;
  generationMode?: "text_to_image" | "image_to_image" | null;
}

export interface PackRevealView {
  generation: BatchGenerationView;
  phase: PackRevealPhase;
  countdown: number;
  statusLabel: string;
  displaySrc: string | null;
  generatedUrl: string | null;
  imageReady: boolean;
  imagePreloadFailed: boolean;
  showGenerated: boolean;
  backgroundGenerating: boolean;
  generationMode: "text_to_image" | "image_to_image" | null;
}

/**
 * Composes generation tracking, theatrical countdown, and preload gate —
 * the full gacha pack-opening state machine.
 */
export function usePackReveal(options: UsePackRevealOptions): PackRevealView {
  const generation = useBatchGeneration({
    batchId: options.batchId,
    initialStatus: options.initialStatus,
    initialImageUrl: options.initialImageUrl,
    initialEstimatedWaitTime: options.initialEstimatedWaitTime,
    initialProgress: options.initialProgress,
    enabled: Boolean(options.batchId),
  });

  const skipCountdown = generation.isDone || Boolean(options.reducedMotion);
  const countdown = useRevealCountdown(options.opened, skipCountdown);

  const generatedUrl = generation.imageUrl ?? options.initialImageUrl;
  const preloadTarget = shouldPreloadRevealImage(generatedUrl, generation.status, {
    opened: options.opened,
  })
    ? generatedUrl
    : null;
  useLinkPreload(preloadTarget);
  const { ready: imageReady, failed: imagePreloadFailed } = useImagePreload(preloadTarget);

  const phase = derivePackRevealPhase({
    opened: options.opened,
    status: generation.status,
    countdown,
    imageUrl: generatedUrl,
    imageReady,
    imagePreloadFailed,
    imageRenderFailed: options.imageRenderFailed,
  });

  const showGenerated = phase === "revealed";
  const displaySrc =
    phase === "unavailable"
      ? null
      : showGenerated
        ? generatedUrl
        : options.referenceImageUrl;
  const backgroundGenerating = !options.opened && generation.isGenerating;
  const statusLabel = generation.fetchError
    ? generation.fetchError
    : packRevealStatusLabel(
        phase,
        countdown,
        generation.error,
        imagePreloadFailed || Boolean(options.imageRenderFailed),
        backgroundGenerating,
        generation.progress,
        options.generationMode,
      );

  return {
    generation,
    phase,
    countdown,
    statusLabel,
    displaySrc,
    generatedUrl,
    imageReady,
    imagePreloadFailed,
    showGenerated,
    backgroundGenerating,
    generationMode: options.generationMode ?? null,
  };
}

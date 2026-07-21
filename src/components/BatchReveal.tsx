"use client";

import Link from "@/components/Link";
import { AvatarImage } from "./AvatarImage";
import { GenerationProgress } from "./GenerationProgress";
import { GenerationRevealFrame } from "./GenerationRevealFrame";
import { TcgCardFrame } from "./TcgCardFrame";
import { useBatchGeneration } from "@/hooks/useBatchGeneration";
import { useImagePreload } from "@/hooks/useImagePreload";
import { useLinkPreload } from "@/hooks/useLinkPreload";
import { clearImagePreloadCache } from "@/lib/batches/client/image-preload-cache";
import { shouldPreloadRevealImage } from "@/lib/batches/client/preload-policy";
import { batchGenerationStatusLabel } from "@/lib/batches/client/stream-events";

/**
 * Live batch generation reveal — SSE + REST reconciliation via useBatchGeneration.
 */
export function BatchReveal({
  batchId,
  initialStatus,
  initialImageUrl,
  initialProgress,
  initialEstimatedWaitTime,
  prompt,
}: {
  batchId: string;
  initialStatus: string;
  initialImageUrl: string | null;
  initialProgress?: number | null;
  initialEstimatedWaitTime?: number | null;
  prompt: string;
}) {
  const generation = useBatchGeneration({
    batchId,
    initialStatus,
    initialImageUrl,
    initialProgress,
    initialEstimatedWaitTime,
    enabled: true,
  });

  const displayUrl = generation.imageUrl ?? initialImageUrl;
  const preloadTarget = shouldPreloadRevealImage(displayUrl, generation.status)
    ? displayUrl
    : null;
  useLinkPreload(preloadTarget);
  const { ready: imageReady, failed: imagePreloadFailed } = useImagePreload(preloadTarget);

  const statusLabel = batchGenerationStatusLabel(
    generation,
    imageReady,
    imagePreloadFailed,
    generation.fetchError,
  );
  const showImage =
    generation.status === "completed" && displayUrl && imageReady && !imagePreloadFailed;

  return (
    <div className="mt-8">
      <GenerationRevealFrame
        statusLabel={statusLabel}
        connectionStatus={generation.connectionStatus}
        fetchError={generation.fetchError}
        isOffline={generation.isOffline}
        onRetry={() => {
          if (displayUrl) clearImagePreloadCache(displayUrl);
          void generation.refresh();
        }}
        isGenerating={generation.isGenerating}
        progress={generation.progress}
      >
        <div className="flex flex-col items-center">
          {showImage ? (
            <TcgCardFrame
              avatarUrl={displayUrl}
              characterName="Generated Avatar"
              variationName="Ascended Batch Print"
              tier="ssr"
              collectibleId={batchId}
            />
          ) : (
            <div className="relative mx-auto aspect-square w-full max-w-md overflow-hidden rounded-2xl border border-edge bg-panelMuted">
              {generation.isGenerating ? (
                <div className="absolute inset-0 flex items-center justify-center">
                  <span className="rounded-full bg-black/70 px-4 py-2 text-sm text-neonSoft">
                    Generating…
                  </span>
                </div>
              ) : generation.status === "completed" && displayUrl && !imagePreloadFailed ? (
                <GenerationProgress />
              ) : imagePreloadFailed ? (
                <div className="absolute inset-0 flex items-center justify-center px-4 text-center text-sm text-gray-400">
                  Image failed to load
                </div>
              ) : null}
            </div>
          )}
        </div>

        <p className="mt-4 text-center text-sm text-gray-500">{statusLabel}</p>
      </GenerationRevealFrame>

      {prompt && (
        <p className="mt-2 truncate text-center text-xs text-gray-600" title={prompt}>
          {prompt}
        </p>
      )}

      <div className="mt-6 flex justify-center gap-4 text-sm">
        <Link href="/forge/collection" className="text-neonSoft hover:underline">
          My avatars
        </Link>
        <Link href="/forge" className="text-gray-400 hover:text-white">
          Back to Forge
        </Link>
      </div>
    </div>
  );
}

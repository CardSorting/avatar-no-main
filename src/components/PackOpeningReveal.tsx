"use client";

import { useState } from "react";
import Link from "@/components/Link";
import { AvatarImage } from "./AvatarImage";
import { GenerationLiveRegion } from "./GenerationLiveRegion";
import { GenerationProgress } from "./GenerationProgress";
import { GenerationProgressBar } from "./GenerationProgressBar";
import { GenerationStatusFooter } from "./GenerationStatusFooter";
import { TierChip } from "./TierChip";
import { TcgCardFrame } from "./TcgCardFrame";
import { usePackReveal } from "@/hooks/usePackReveal";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { clearImagePreloadCache, markImagePreloadFailed } from "@/lib/batches/client/image-preload-cache";
import { BRAND } from "@/lib/branding";
import type { RarityTier } from "@/lib/types";

interface PackOpeningRevealProps {
  pack: {
    collectibleId: string;
    displayName: string;
    characterName: string;
    variationName: string;
    tier: RarityTier;
    referenceImageUrl: string | null;
    imageUrl: string | null;
  };
  batch: {
    id: string | null;
    status: string;
    imageUrl: string | null;
    prompt: string;
    estimatedWaitTime?: number;
    progress?: number | null;
    generationMode?: "text_to_image" | "image_to_image" | null;
  };
}

export function PackOpeningReveal({ pack, batch }: PackOpeningRevealProps) {
  const [opened, setOpened] = useState(false);
  const [imageRenderFailed, setImageRenderFailed] = useState(false);
  const reducedMotion = useReducedMotion();

  const reveal = usePackReveal({
    batchId: batch.id,
    initialStatus: batch.status,
    initialImageUrl: batch.imageUrl,
    initialEstimatedWaitTime: batch.estimatedWaitTime ?? null,
    initialProgress: batch.progress ?? null,
    referenceImageUrl: pack.referenceImageUrl,
    opened,
    reducedMotion,
    imageRenderFailed,
    generationMode: batch.generationMode ?? null,
  });

  const packCode = pack.collectibleId.replace(/^inst_/, "").slice(-6).toUpperCase();
  const teaseActive = !reveal.showGenerated && reveal.phase !== "unavailable";
  const teaseBlur =
    teaseActive && !reducedMotion && (reveal.phase === "countdown" || reveal.phase === "finalizing");

  return (
    <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)] lg:items-start">
      <GenerationLiveRegion message={reveal.statusLabel} />
      <GenerationStatusFooter
        connectionStatus={reveal.generation.connectionStatus}
        fetchError={reveal.generation.fetchError}
        isOffline={reveal.generation.isOffline}
        onRetry={() => {
          setImageRenderFailed(false);
          if (reveal.generatedUrl) clearImagePreloadCache(reveal.generatedUrl);
          void reveal.generation.refresh();
        }}
      />

      <section className="rounded-2xl border border-edge bg-panel p-5">
        <div className="relative mx-auto aspect-[7/10] w-full max-w-sm">
          <div
            className={`absolute inset-0 overflow-hidden rounded-xl border border-gold/50 bg-panelMuted shadow-glow transition duration-500 ${
              opened ? "-translate-y-6 rotate-[-4deg] scale-90 opacity-25" : "translate-y-0"
            }`}
          >
            <div className="absolute inset-0 bg-[linear-gradient(145deg,#181824_0%,#101019_52%,#2a2130_100%)]" />
            <div className="absolute inset-x-0 top-0 h-10 border-b border-white/10 bg-[repeating-linear-gradient(90deg,rgba(255,255,255,0.18)_0_8px,rgba(255,255,255,0.04)_8px_16px)]" />
            <div className="absolute inset-x-0 bottom-0 h-10 border-t border-white/10 bg-[repeating-linear-gradient(90deg,rgba(255,209,102,0.2)_0_8px,rgba(255,255,255,0.04)_8px_16px)]" />
            <div className="absolute inset-x-7 top-16 rounded-lg border border-gold/50 bg-black/25 px-4 py-5 text-center">
              <p className="text-3xl font-black tracking-[0.2em] text-white">{BRAND.name}</p>
              <p className="mt-2 text-xs font-semibold uppercase tracking-[0.28em] text-gold">Avatar Booster</p>
            </div>
            <div className="absolute inset-x-8 bottom-20 rounded-lg border border-white/10 bg-black/30 px-4 py-4">
              <p className="text-sm font-semibold text-white">{pack.characterName}</p>
              <p className="mt-1 truncate text-xs text-gray-400">{pack.variationName}</p>
              <p className="mt-4 text-[10px] uppercase tracking-[0.22em] text-gray-500">Pack {packCode}</p>
            </div>
            <div className="absolute -left-14 top-1/2 h-16 w-[130%] -rotate-12 bg-gold/15" />
            <div className="absolute -right-12 top-1/3 h-12 w-[100%] rotate-12 bg-ur/15" />
          </div>

          {opened && (
            <div className="flex flex-col items-center">
              {reveal.phase === "countdown" || reveal.phase === "finalizing" || !reveal.showGenerated ? (
                <div className="relative aspect-[3/4] w-full max-w-[19rem] overflow-hidden rounded-xl border border-gold/60 bg-ink shadow-glow">
                  <AvatarImage
                    key={reveal.displaySrc ?? "pending"}
                    src={reveal.displaySrc}
                    fallbackSrc={null}
                    allowFallback={false}
                    preloaded={reveal.showGenerated && reveal.imageReady}
                    onLoadError={(failedUrl) => {
                      if (reveal.generatedUrl && failedUrl === reveal.generatedUrl) {
                        markImagePreloadFailed(failedUrl);
                        setImageRenderFailed(true);
                      }
                    }}
                    alt={pack.displayName}
                    sizes="(max-width: 1024px) 80vw, 320px"
                    className={`object-cover${reducedMotion ? "" : " transition duration-700"} ${
                      teaseBlur ? "blur-md grayscale opacity-50 scale-105" : "scale-100 blur-0 grayscale-0 opacity-100"
                    }`}
                    emptyLabel={
                      reveal.phase === "unavailable"
                        ? "Image failed to load"
                        : reveal.phase === "finalizing"
                          ? "Loading avatar…"
                          : "Awaiting image"
                    }
                  />

                  {reveal.phase === "countdown" && !reducedMotion && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/40 backdrop-blur-sm">
                      <div className="flex h-20 w-20 animate-pulse items-center justify-center rounded-full border-2 border-neon bg-black/60 shadow-glow">
                        <span className="text-3xl font-black tracking-wider text-neon">{reveal.countdown}</span>
                      </div>
                      <span className="mt-3 text-[10px] font-bold uppercase tracking-[0.25em] text-neon animate-pulse">
                        Revealing
                      </span>
                    </div>
                  )}

                  {reveal.phase === "finalizing" && reveal.showGenerated === false && (
                    <GenerationProgress
                      sublabel={
                        reveal.generationMode === "text_to_image" ? "Forging" : "Finalizing"
                      }
                    />
                  )}

                  <div className="absolute inset-x-0 bottom-0 bg-black/75 p-4 backdrop-blur">
                    <div className="flex items-center gap-2">
                      <TierChip tier={pack.tier} />
                      <span className="text-[10px] uppercase tracking-[0.18em] text-gray-400">Pack {packCode}</span>
                    </div>
                    <h2 className="mt-2 text-base font-semibold text-white">{pack.displayName}</h2>
                    <p className="mt-1 text-xs text-gray-400">{reveal.statusLabel}</p>
                  </div>
                </div>
              ) : (
                <TcgCardFrame
                  avatarUrl={reveal.displaySrc}
                  characterName={pack.characterName}
                  variationName={pack.variationName}
                  tier={pack.tier}
                  collectibleId={pack.collectibleId}
                />
              )}
            </div>
          )}
        </div>

        {!opened ? (
          <>
            <button
              onClick={() => setOpened(true)}
              className="mt-6 w-full rounded-lg bg-neon px-5 py-3 text-sm font-semibold text-white shadow-glow transition hover:bg-neonSoft"
            >
              Tear seal
            </button>
            {reveal.backgroundGenerating && (
              <p className="mt-2 text-center text-xs text-neonSoft/80" role="status">
                Generation in progress…
              </p>
            )}
            {reveal.backgroundGenerating && (
              <div className="mx-auto mt-2 max-w-xs">
                <GenerationProgressBar progress={reveal.generation.progress} />
              </div>
            )}
          </>
        ) : (
          <div className="mt-6 flex flex-wrap justify-center gap-3 text-sm">
            <Link href="/forge/collection" className="rounded-lg bg-neon px-4 py-2 font-medium text-white">
              My avatars
            </Link>
            <Link href="/forge" className="rounded-lg border border-edge px-4 py-2 text-gray-300 hover:text-white">
              Open another
            </Link>
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-edge bg-panel p-5">
        <div className="flex items-center gap-2">
          <TierChip tier={pack.tier} />
          <span className="text-xs uppercase tracking-[0.18em] text-gray-500">Purchased pack</span>
        </div>
        <h1 className="mt-3 text-2xl font-semibold text-white">{pack.displayName}</h1>
        <dl className="mt-6 divide-y divide-edge text-sm">
          <div className="grid gap-1 py-3 sm:grid-cols-[8rem_1fr] sm:items-center">
            <dt className="text-xs text-gray-500">Character</dt>
            <dd className="font-medium text-white">{pack.characterName}</dd>
          </div>
          <div className="grid gap-1 py-3 sm:grid-cols-[8rem_1fr] sm:items-center">
            <dt className="text-xs text-gray-500">Variant</dt>
            <dd className="font-medium text-white">{pack.variationName}</dd>
          </div>
          <div className="grid gap-1 py-3 sm:grid-cols-[8rem_1fr] sm:items-center">
            <dt className="text-xs text-gray-500">Pack</dt>
            <dd className="break-all font-mono text-xs text-white">{pack.collectibleId}</dd>
          </div>
          <div className="grid gap-1 py-3 sm:grid-cols-[8rem_1fr] sm:items-center">
            <dt className="text-xs text-gray-500">Status</dt>
            <dd className="font-medium text-white">{reveal.statusLabel}</dd>
          </div>
        </dl>
        {batch.prompt && (
          <p className="mt-5 line-clamp-3 text-xs text-gray-600" title={batch.prompt}>
            {batch.prompt}
          </p>
        )}
      </section>
    </div>
  );
}

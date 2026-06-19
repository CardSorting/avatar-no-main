"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AvatarImage } from "./AvatarImage";
import { TierChip } from "./TierChip";
import { useEventStream, type StreamEvent } from "@/hooks/useEventStream";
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
  };
}

interface BatchFetchResponse {
  status?: string;
  jobs?: Array<{ imageUrl?: string | null; error?: string | null }>;
  estimatedWaitTime?: number;
}

function applyBatchJobUpdate(
  event: string,
  payload: { imageUrl?: string; error?: string; status?: string },
  setImageUrl: (url: string) => void,
  setStatus: (status: string) => void,
  setError: (error: string | null) => void,
): void {
  const completed = event === "avatar_completed" || event === "generation_completed";
  const failed = event === "avatar_failed" || event === "generation_failed";
  if (completed) {
    if (payload.imageUrl) setImageUrl(payload.imageUrl);
    setStatus("completed");
  } else if (failed) {
    if (payload.error) setError(payload.error);
    setStatus("failed");
  } else if (event === "batch_progress" && payload.status) {
    setStatus(payload.status);
  }
}

function statusLabel(status: string, error: string | null, countdown: number, opened: boolean): string {
  if (opened && countdown > 0 && status !== "failed") {
    return `Revealing in ${countdown}s...`;
  }
  if (status === "completed") return "Added to My avatars.";
  if (status === "failed") return `Generation failed${error ? `: ${error}` : ""}. Credits were refunded.`;
  if (status === "running") return "Generating avatar...";
  return "Queued for generation...";
}

export function PackOpeningReveal({ pack, batch }: PackOpeningRevealProps) {
  const [opened, setOpened] = useState(false);
  const [status, setStatus] = useState(batch.status);
  const [imageUrl, setImageUrl] = useState(
    () => pack.imageUrl ?? batch.imageUrl ?? pack.referenceImageUrl,
  );
  const [error, setError] = useState<string | null>(null);
  const [countdown, setCountdown] = useState(() =>
    batch.status === "completed" || batch.status === "failed" ? 0 : (batch.estimatedWaitTime ?? 5),
  );

  const done = status === "completed" || status === "failed";
  const packCode = pack.collectibleId.replace(/^inst_/, "").slice(-6).toUpperCase();

  // Reveal the generated image once the dramatic countdown finishes and the job completed.
  const revealed = opened && status === "completed" && countdown <= 0;
  const displaySrc = revealed ? imageUrl : pack.referenceImageUrl;

  // Countdown runs to zero after the pack is opened — independent of generation status.
  useEffect(() => {
    if (!opened || countdown <= 0) return;
    const timer = setInterval(() => {
      setCountdown((prev) => Math.max(prev - 1, 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [opened, countdown]);

  useEventStream(
    batch.id ? [`batch:${batch.id}`] : [],
    (e: StreamEvent) => {
      const payload = (e.payload ?? {}) as { imageUrl?: string; error?: string; status?: string; estimatedWaitTime?: number };
      applyBatchJobUpdate(e.event, payload, setImageUrl, setStatus, setError);
      if (e.event === "batch_progress") {
        if (payload.status === "completed" || payload.status === "failed" || payload.status === "running") {
          setStatus(payload.status);
        }
        if (typeof payload.estimatedWaitTime === "number" && payload.estimatedWaitTime > 0 && !opened) {
          setCountdown(payload.estimatedWaitTime);
        }
      }
    },
    Boolean(batch.id) && !done,
  );

  // Catch-up fetch: generation may finish before the user opens the pack or before SSE connects.
  useEffect(() => {
    if (!batch.id || done) return;
    let active = true;

    const sync = () =>
      fetch(`/api/batches/${batch.id}`)
        .then((res) => (res.ok ? res.json() : null))
        .then((data: BatchFetchResponse | null) => {
          if (!active || !data) return;
          const job = data.jobs?.[0];
          if (job?.imageUrl) setImageUrl(job.imageUrl);
          if (job?.error) setError(job.error);
          if (data.status === "completed" || data.status === "failed" || data.status === "running") {
            setStatus(data.status);
          }
          if (
            typeof data.estimatedWaitTime === "number" &&
            data.estimatedWaitTime > 0 &&
            !opened &&
            status !== "completed" &&
            status !== "failed"
          ) {
            setCountdown(data.estimatedWaitTime);
          }
        })
        .catch(() => {});

    void sync();
    const interval = setInterval(sync, 2000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [batch.id, done, opened, status]);

  return (
    <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)] lg:items-start">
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
              <p className="text-3xl font-black tracking-[0.2em] text-white">GALX</p>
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
            <div className="absolute inset-0 flex items-center justify-center">
              <div className="relative aspect-[3/4] w-full max-w-[19rem] overflow-hidden rounded-xl border border-gold/60 bg-ink shadow-glow">
                <AvatarImage
                  src={displaySrc}
                  fallbackSrc={revealed ? null : pack.referenceImageUrl}
                  alt={pack.displayName}
                  sizes="(max-width: 1024px) 80vw, 320px"
                  className={`object-cover transition duration-700 ${
                    !revealed ? "blur-md grayscale opacity-50 scale-105" : "scale-100 blur-0 grayscale-0 opacity-100"
                  }`}
                  emptyLabel="Awaiting image"
                />

                {/* Countdown overlay */}
                {opened && countdown > 0 && status !== "failed" && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/40 backdrop-blur-sm">
                    <div className="flex h-20 w-20 animate-pulse items-center justify-center rounded-full border-2 border-neon bg-black/60 shadow-glow">
                      <span className="text-3xl font-black tracking-wider text-neon">{countdown}</span>
                    </div>
                    <span className="mt-3 text-[10px] font-bold uppercase tracking-[0.25em] text-neon animate-pulse">
                      Revealing
                    </span>
                  </div>
                )}

                {/* Finalizing overlay (countdown finished but generation still in progress) */}
                {opened && countdown === 0 && status !== "completed" && status !== "failed" && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/40 backdrop-blur-sm">
                    <div className="h-10 w-10 animate-spin rounded-full border-2 border-neon border-t-transparent shadow-glow" />
                    <span className="mt-3 text-[10px] font-bold uppercase tracking-[0.25em] text-gray-400">
                      Finalizing
                    </span>
                  </div>
                )}

                <div className="absolute inset-x-0 bottom-0 bg-black/75 p-4 backdrop-blur">
                  <div className="flex items-center gap-2">
                    <TierChip tier={pack.tier} />
                    <span className="text-[10px] uppercase tracking-[0.18em] text-gray-400">Pack {packCode}</span>
                  </div>
                  <h2 className="mt-2 text-base font-semibold text-white">{pack.displayName}</h2>
                  <p className="mt-1 text-xs text-gray-400">{statusLabel(status, error, countdown, opened)}</p>
                </div>
              </div>
            </div>
          )}
        </div>

        {!opened ? (
          <button
            onClick={() => setOpened(true)}
            className="mt-6 w-full rounded-lg bg-neon px-5 py-3 text-sm font-semibold text-white shadow-glow transition hover:bg-neonSoft"
          >
            Tear seal
          </button>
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
            <dd className="font-medium text-white">{statusLabel(status, error, countdown, opened)}</dd>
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

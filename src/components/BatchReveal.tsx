"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useEventStream, type StreamEvent } from "@/hooks/useEventStream";

/**
 * Live generation reveal via SSE (replaces the polling loop and the LiveView
 * reveal subscription). Subscribes to the batch topic and reacts to
 * generation_completed / generation_failed / batch_progress events.
 */
export function BatchReveal({
  batchId,
  initialStatus,
  initialImageUrl,
  prompt,
}: {
  batchId: string;
  initialStatus: string;
  initialImageUrl: string | null;
  prompt: string;
}) {
  const [status, setStatus] = useState(initialStatus);
  const [imageUrl, setImageUrl] = useState(initialImageUrl);
  const [error, setError] = useState<string | null>(null);

  const done = status === "completed" || status === "failed";

  useEventStream(
    [`batch:${batchId}`],
    (e: StreamEvent) => {
      const payload = (e.payload ?? {}) as { imageUrl?: string; error?: string; status?: string };
      if (e.event === "generation_completed") {
        if (payload.imageUrl) setImageUrl(payload.imageUrl);
        setStatus("completed");
      } else if (e.event === "generation_failed") {
        if (payload.error) setError(payload.error);
        setStatus("failed");
      } else if (e.event === "batch_progress" && payload.status) {
        setStatus(payload.status);
      }
    },
    !done, // stop streaming once terminal
  );

  const generating = status === "pending" || status === "running";

  // Catch-up fetch on mount: closes the race where generation finished between
  // server render and the SSE connection opening. The /api/batches/:id route
  // remains available as a fallback / reconciliation source.
  useEffect(() => {
    if (!generating) return;
    let active = true;
    fetch(`/api/batches/${batchId}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { status?: string; jobs?: Array<{ imageUrl?: string | null; error?: string | null }> } | null) => {
        if (!active || !data) return;
        const job = data.jobs?.[0];
        if (job?.imageUrl) setImageUrl(job.imageUrl);
        if (job?.error) setError(job.error);
        if (data.status === "completed" || data.status === "failed") setStatus(data.status);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [batchId]);

  return (
    <div className="mt-8">
      <div className="relative mx-auto aspect-square w-full max-w-md overflow-hidden rounded-2xl border border-edge bg-panelMuted">
        {imageUrl && (
          <Image
            src={imageUrl}
            alt="Generated avatar"
            fill
            unoptimized
            className={`object-cover transition ${generating ? "animate-pulse opacity-60" : ""}`}
          />
        )}
        {generating && (
          <div className="absolute inset-0 flex items-center justify-center">
            <span className="rounded-full bg-black/70 px-4 py-2 text-sm text-neonSoft">Generating…</span>
          </div>
        )}
      </div>

      <p className="mt-4 text-center text-sm text-gray-500">
        {status === "completed"
          ? "Done — added to My avatars."
          : status === "failed"
            ? `Generation failed${error ? `: ${error}` : ""}. Credits were refunded.`
            : "Your avatar is being generated…"}
      </p>

      {prompt && <p className="mt-2 truncate text-center text-xs text-gray-600" title={prompt}>{prompt}</p>}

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

"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";

interface BatchResponse {
  status: "pending" | "running" | "completed" | "failed";
  jobs: Array<{ status: string; imageUrl: string | null; error: string | null }>;
}

/**
 * Polls /api/batches/:id until the single job reaches a terminal state, then
 * shows the generated image. Replaces the LiveView reveal subscription.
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

  useEffect(() => {
    if (status === "completed" || status === "failed") return;
    let active = true;
    const interval = setInterval(async () => {
      try {
        const res = await fetch(`/api/batches/${batchId}`);
        if (!res.ok) return;
        const data = (await res.json()) as BatchResponse;
        if (!active) return;
        setStatus(data.status);
        const job = data.jobs[0];
        if (job?.imageUrl) setImageUrl(job.imageUrl);
        if (job?.error) setError(job.error);
        if (data.status === "completed" || data.status === "failed") clearInterval(interval);
      } catch {
        /* keep polling */
      }
    }, 1500);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [batchId, status]);

  const generating = status === "pending" || status === "running";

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

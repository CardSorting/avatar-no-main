"use client";

import Link from "@/components/Link";

export default function BatchRevealError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="mx-auto max-w-2xl px-4 py-12 text-center">
      <h1 className="text-xl font-semibold text-white">Generation reveal unavailable</h1>
      <p className="mt-2 text-sm text-gray-400">
        {error.message || "Something went wrong loading this batch."}
      </p>
      <div className="mt-6 flex justify-center gap-3 text-sm">
        <button
          type="button"
          onClick={reset}
          className="rounded-lg bg-neon px-4 py-2 font-medium text-white"
        >
          Try again
        </button>
        <Link href="/forge" className="rounded-lg border border-edge px-4 py-2 text-gray-300">
          Back to Forge
        </Link>
      </div>
    </div>
  );
}

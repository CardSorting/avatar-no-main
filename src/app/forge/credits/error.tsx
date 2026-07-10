"use client";

import Link from "@/components/Link";

export default function CreditsError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="mx-auto max-w-md px-4 py-20 text-center">
      <div className="rounded-2xl border border-edge bg-panel p-8">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-ur">Wallet unavailable</p>
        <h1 className="mt-3 text-xl font-semibold text-white">The Drip Station lost its connection</h1>
        <p className="mt-2 text-sm leading-6 text-gray-400">Your credits are safe. Retry the wallet connection or continue browsing while it recovers.</p>
        <div className="mt-6 flex justify-center gap-3">
          <button type="button" onClick={reset} className="min-h-11 rounded-lg bg-neon px-4 py-2 text-sm font-medium text-white shadow-glow hover:bg-neonSoft">Retry</button>
          <Link href="/forge" className="inline-flex min-h-11 items-center rounded-lg border border-edge px-4 py-2 text-sm text-gray-300 hover:text-white">Back to Forge</Link>
        </div>
      </div>
    </div>
  );
}

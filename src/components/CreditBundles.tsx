"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

interface PublicBundle {
  id: string;
  name: string;
  description: string;
  credits: number;
  priceCents: number;
  currency: string;
}

/**
 * Credit bundle purchase grid. Posts to /api/credits/checkout. When Stripe is
 * configured the response carries a hosted checkoutUrl to redirect to; in dev
 * fallback the credits are granted immediately and we refresh.
 */
export function CreditBundles({
  bundles,
  checkoutAvailable,
}: {
  bundles: PublicBundle[];
  checkoutAvailable: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function buy(bundleId: string) {
    setBusy(bundleId);
    setError(null);
    try {
      const res = await fetch("/api/credits/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bundleId }),
      });
      const data = (await res.json()) as { checkoutUrl?: string; error?: string; mode?: string };
      if (!res.ok) {
        setError(data.error ?? "Checkout failed.");
        return;
      }
      if (data.checkoutUrl) {
        // Real Stripe Checkout — redirect to the hosted page.
        window.location.href = data.checkoutUrl;
        return;
      }
      // Dev direct fulfillment — balance updated immediately.
      router.refresh();
    } catch {
      setError("Network error.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="mt-8">
      {!checkoutAvailable && (
        <p className="mb-4 rounded-lg border border-edge bg-panel/60 px-4 py-2 text-xs text-gray-500">
          Stripe is not configured — purchases are fulfilled instantly in dev mode for testing.
        </p>
      )}
      <div className="grid gap-4 sm:grid-cols-3">
        {bundles.map((b) => (
          <div key={b.id} className="flex flex-col rounded-xl border border-edge bg-panel p-5">
            <h3 className="font-semibold text-white">{b.name}</h3>
            <p className="mt-1 text-2xl font-semibold text-gold">{b.credits.toLocaleString()}</p>
            <p className="mt-1 flex-1 text-xs text-gray-500">{b.description}</p>
            <button
              onClick={() => buy(b.id)}
              disabled={busy !== null}
              className="mt-4 rounded-lg bg-neon px-4 py-2 text-sm font-medium text-white shadow-glow transition hover:bg-neonSoft disabled:opacity-50"
            >
              {busy === b.id
                ? "…"
                : `${(b.priceCents / 100).toLocaleString("en-US", { style: "currency", currency: b.currency.toUpperCase() })}`}
            </button>
          </div>
        ))}
      </div>
      {error && <p className="mt-4 text-sm text-ur">{error}</p>}
    </div>
  );
}

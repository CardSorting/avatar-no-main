"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import Link from "@/components/Link";
import { broadcastCreditBalance } from "@/lib/client/wallet-events";

/** Client bid form posting to the bids API (MarketplaceLive bid event). */
export function BidPanel({
  characterId,
  auctionId,
  minimumBid,
  signedIn,
}: {
  characterId: string;
  auctionId: string;
  minimumBid: number;
  signedIn: boolean;
}) {
  const router = useRouter();
  const [amount, setAmount] = useState(minimumBid);
  const [busy, setBusy] = useState(false);
  const [refreshing, startRefresh] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  async function placeBid() {
    setBusy(true);
    setError(null);
    setSuccess(false);
    try {
      const res = await fetch(
        `/api/marketplace/characters/${characterId}/auctions/${auctionId}/bids`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ amount }),
        },
      );
      const data = (await res.json()) as { error?: string; creditsRemaining?: number };
      if (!res.ok) {
        setError(
          data.error === "insufficient_credits"
            ? "Not enough credits to escrow this bid."
            : data.error === "bid_too_low"
              ? `Bid must be at least ${minimumBid}.`
              : data.error === "auction_not_active"
                ? "This auction has ended."
                : "Bid failed.",
        );
        return;
      }
      if (data.creditsRemaining != null) broadcastCreditBalance(data.creditsRemaining);
      setSuccess(true);
      startRefresh(() => router.refresh());
    } catch {
      setError("Network error.");
    } finally {
      setBusy(false);
    }
  }

  if (!signedIn) {
    return (
      <Link href="/login" className="mt-4 inline-block rounded-lg bg-neon px-4 py-2 text-sm font-medium text-white">
        Sign in to bid
      </Link>
    );
  }

  return (
    <div className="mt-4 rounded-xl border border-edge bg-panel p-4">
      <label className="block text-xs text-gray-500">Your bid (min {minimumBid})</label>
      <div className="mt-2 flex gap-2">
        <input
          type="number"
          min={minimumBid}
          value={amount}
          onChange={(e) => setAmount(Number(e.target.value))}
          className="w-32 rounded-md border border-edge bg-ink px-3 py-2 text-sm text-white"
        />
        <button
          onClick={placeBid}
          disabled={busy || refreshing || amount < minimumBid}
          className="rounded-md bg-neon px-4 py-2 text-sm font-medium text-white shadow-glow transition hover:bg-neonSoft disabled:opacity-50"
        >
          {busy ? "Placing…" : refreshing ? "Updating…" : "Place bid"}
        </button>
      </div>
      {error && (
        <div className="mt-2 text-sm text-ur flex flex-wrap items-center gap-1.5 font-medium">
          <span>{error}</span>
          {error.includes("credits") && (
            <Link
              href={`/forge/credits?returnTo=${encodeURIComponent(`/marketplace/characters/${characterId}/listings/${auctionId}`)}`}
              className="ml-1 text-neonSoft hover:underline"
            >
              Refill at Drip Station →
            </Link>
          )}
        </div>
      )}
      {success && !error && <p role="status" className="mt-2 text-sm text-emerald-400">Bid placed successfully.</p>}
      <p className="mt-2 text-[11px] text-gray-600">
        Bids escrow credits immediately. If you are outbid, your credits are returned automatically.
      </p>
    </div>
  );
}

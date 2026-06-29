"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import Link from "@/components/Link";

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
  const [error, setError] = useState<string | null>(null);

  async function placeBid() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/marketplace/characters/${characterId}/auctions/${auctionId}/bids`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ amount }),
        },
      );
      const data = (await res.json()) as { error?: string };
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
      router.refresh();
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
          disabled={busy || amount < minimumBid}
          className="rounded-md bg-neon px-4 py-2 text-sm font-medium text-white shadow-glow transition hover:bg-neonSoft disabled:opacity-50"
        >
          {busy ? "Placing…" : "Place bid"}
        </button>
      </div>
      {error && (
        <div className="mt-2 text-sm text-ur flex flex-wrap items-center gap-1.5 font-medium">
          <span>{error}</span>
          {error.includes("credits") && (
            <Link href="/forge/credits" className="text-neonSoft hover:underline ml-1">
              Refill at Drip Station →
            </Link>
          )}
        </div>
      )}
      <p className="mt-2 text-[11px] text-gray-600">
        Bids escrow credits immediately. If you are outbid, your credits are returned automatically.
      </p>
    </div>
  );
}

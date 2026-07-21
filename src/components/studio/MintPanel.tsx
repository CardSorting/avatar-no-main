"use client";

import { useState, useCallback, useEffect, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useBatchGeneration } from "@/hooks/useBatchGeneration";
import { broadcastCreditBalance } from "@/lib/client/wallet-events";
import { useWallet } from "@/components/WalletProvider";

import { AvatarImage } from "@/components/AvatarImage";
import { BondingCurveChart } from "./BondingCurveChart";
import { GenerationProgressBar } from "@/components/GenerationProgressBar";
import Link from "@/components/Link";

function idempotencyKey(): string {
  return `mint_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

interface MintPanelProps {
  collectionId: string;
  currentPrice: number;
  sharesSold: number;
  sharesCap: number;
  initialCredits: number;
  soldOut: boolean;
  graduated: boolean;
  creatorRoyaltyPercent: number;
  totalRaiseIfSoldOut: number;
  curvePoints: Array<{ share: number; mintPrice: number }>;
  userShares: Array<{ id: string; mintPrice: number; shareIndex: number }>;
  coverImageUrl: string;
}

export function MintPanel({
  collectionId,
  currentPrice,
  sharesSold,
  sharesCap,
  initialCredits,
  soldOut,
  graduated,
  creatorRoyaltyPercent,
  totalRaiseIfSoldOut,
  curvePoints,
  userShares,
  coverImageUrl,
}: MintPanelProps) {
  const router = useRouter();
  const { balance, scope, scopeWallet, seedBalance } = useWallet();
  const [localCredits, setLocalCredits] = useState(initialCredits);
  const credits = scope === "mint_panel" && balance != null ? balance : localCredits;

  useEffect(() => {
    scopeWallet("mint_panel");
    seedBalance(initialCredits);
  }, [initialCredits, scopeWallet, seedBalance]);

  const [busy, setBusy] = useState(false);
  const [refreshing, startRefresh] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [batchId, setBatchId] = useState<string | null>(null);
  const [sellSuccess, setSellSuccess] = useState<number | null>(null);



  const generation = useBatchGeneration({
    batchId,
    initialStatus: batchId ? "running" : undefined,
    enabled: Boolean(batchId),
  });

  async function mint() {
    setBusy(true);
    setError(null);
    setSellSuccess(null);
    try {
      const res = await fetch(`/api/studio/collections/${collectionId}/mint`, {
        method: "POST",
        headers: { "Idempotency-Key": idempotencyKey() },
      });
      const data = (await res.json()) as {
        error?: string;
        batch?: { id: string };
        creditsRemaining?: number;
      };
      if (!res.ok) {
        setError(
          data.error === "insufficient_credits"
            ? "Not enough credits."
            : data.error === "creator_cannot_mint"
              ? "Creators cannot mint their own collection."
              : data.error === "sold_out"
                ? "Sold out."
                : data.error === "mint_daily_cap"
                  ? "Daily mint limit reached. Try again tomorrow."
                  : data.error === "mint_new_user_cap"
                    ? "New collector daily limit reached. Try again tomorrow."
                    : data.error === "rate_limited"
                      ? "Too many requests — wait a moment."
                      : data.error === "concurrent_mint"
                        ? "Another mint is in progress. Retry."
                        : "Mint failed.",
        );
        return;
      }
      if (data.creditsRemaining != null) {
        setLocalCredits(data.creditsRemaining);
        broadcastCreditBalance(data.creditsRemaining);
      }
      if (data.batch?.id) setBatchId(data.batch.id);
      startRefresh(() => router.refresh());
    } catch {
      setError("Network error.");
    } finally {
      setBusy(false);
    }
  }

  const sellShare = useCallback(
    async (shareId: string) => {
      setBusy(true);
      setError(null);
      try {
        const res = await fetch(`/api/studio/collections/${collectionId}/sell`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Idempotency-Key": idempotencyKey(),
          },
          body: JSON.stringify({ shareId }),
        });
        const data = (await res.json()) as {
          error?: string;
          creditsReturned?: number;
          creditsRemaining?: number;
        };
        if (!res.ok) {
          setError(
            data.error === "share_listed_on_marketplace"
              ? "Unlist from marketplace before selling back."
              : data.error === "already_sold_back"
                ? "Already sold back."
                : data.error === "concurrent_sell"
                  ? "Sell in progress — retry."
                  : "Sell-back failed.",
          );
          return;
        }
        if (data.creditsReturned != null) setSellSuccess(data.creditsReturned);
        if (data.creditsRemaining != null) {
          setLocalCredits(data.creditsRemaining);
          broadcastCreditBalance(data.creditsRemaining);
        }
        startRefresh(() => router.refresh());
      } catch {
        setError("Network error.");
      } finally {
        setBusy(false);
      }
    },
    [collectionId, router],
  );

  const canAfford = credits >= currentPrice;
  const progress = sharesCap > 0 ? Math.round((sharesSold / sharesCap) * 100) : 0;
  const isGenerating = generation.isGenerating;
  const revealedUrl = generation.imageUrl;

  return (
    <div className="rounded-2xl border border-edge bg-panel p-5">
      <h3 className="text-lg font-semibold">Trade on the curve</h3>
      <p className="mt-1 text-sm text-gray-400">
        Async mint reveal (like Forge packs). {creatorRoyaltyPercent}% creator royalty. Sell back at 85% of mint price.
      </p>

      <BondingCurveChart points={curvePoints} currentShare={sharesSold + 1} className="mt-4 rounded-xl bg-panelMuted p-2" />

      <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
        <div className="rounded-xl bg-panelMuted p-3">
          <p className="text-xs text-gray-500">Mint price</p>
          <p className="text-xl font-semibold text-neonSoft">
            {soldOut || graduated ? "—" : `${currentPrice} cr`}
          </p>
        </div>
        <div className="rounded-xl bg-panelMuted p-3">
          <p className="text-xs text-gray-500">Balance</p>
          <p className="text-xl font-semibold">{credits} cr</p>
        </div>
      </div>

      <div className="mt-3">
        <div className="flex justify-between text-xs text-gray-500">
          <span>{graduated ? "Graduated (one-way)" : `${progress}% to graduation`}</span>
          <span>{sharesSold}/{sharesCap}</span>
        </div>
        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-panelMuted">
          <div className="h-full rounded-full bg-neon" style={{ width: `${progress}%` }} />
        </div>
      </div>

      {(isGenerating || revealedUrl) && (
        <div className="relative mt-4 aspect-square w-full max-w-[200px] overflow-hidden rounded-xl border border-neon/30">
          <AvatarImage
            src={revealedUrl ?? coverImageUrl}
            alt="Generating"
            sizes="200px"
            emptyLabel="Generating variant…"
          />
          {isGenerating && (
            <div className="absolute inset-x-0 bottom-0 bg-ink/80 p-2">
              <GenerationProgressBar progress={generation.progress} />
            </div>
          )}
        </div>
      )}

      {error && <p className="mt-3 text-sm text-red-400">{error}</p>}
      {sellSuccess != null && (
        <p className="mt-3 text-sm text-green-400">Sold back for {sellSuccess} credits.</p>
      )}

      <button
        type="button"
        disabled={busy || refreshing || isGenerating || soldOut || graduated || !canAfford}
        onClick={mint}
        className="mt-4 w-full rounded-xl bg-neon px-4 py-3 text-sm font-semibold text-white hover:bg-neonSoft disabled:opacity-40"
      >
        {isGenerating ? "Generating variant…" : busy ? "Minting…" : refreshing ? "Updating…" : graduated ? "Graduated" : soldOut ? "Sold out" : canAfford ? `Mint for ${currentPrice} credits` : "Insufficient credits"}
      </button>

      {!canAfford && !soldOut && !graduated && (
        <Link
          href={`/forge/credits?returnTo=${encodeURIComponent(`/studio/collections/${collectionId}`)}`}
          className="mt-3 inline-flex min-h-11 w-full items-center justify-center rounded-xl border border-neon/40 px-4 py-2 text-sm font-medium text-neonSoft transition hover:bg-neon/10"
        >
          Refill at Drip Station →
        </Link>
      )}

      {userShares.length > 0 && !graduated && (
        <div className="mt-4 border-t border-edge pt-4">
          <p className="mb-2 text-xs font-medium text-gray-400">Your shares</p>
          <ul className="space-y-2">
            {userShares.map((s) => {
              const quote = Math.max(1, Math.floor(s.mintPrice * 0.85));
              return (
                <li key={s.id} className="flex items-center justify-between text-xs">
                  <span>#{s.shareIndex} · paid {s.mintPrice} cr</span>
                  <button
                    type="button"
                    disabled={busy || refreshing}
                    onClick={() => sellShare(s.id)}
                    className="rounded-lg border border-edge px-2 py-1 hover:border-neon/40"
                  >
                    Sell ~{quote} cr
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}

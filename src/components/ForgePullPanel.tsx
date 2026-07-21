"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "@/components/Link";
import { broadcastCreditBalance } from "@/lib/client/wallet-events";
import { useWallet } from "@/components/WalletProvider";
import { useRouter } from "next/navigation";
import { TierChip } from "./TierChip";
import type { RarityTier } from "@/lib/types";

interface PullResponse {
  pull: {
    pullId: string;
    collectibleId: string;
    characterName: string;
    variationName: string;
    displayName: string;
    tier: RarityTier;
    imageUrl: string | null;
  };
  batch: { id: string; status: string };
  creditsRemaining: number;
  openingPath: string;
}

/**
 * Open-pack widget. Calls POST /api/forge/pull and shows the result.
 * Replaces the LiveView "open pack" button + reveal handling in forge_live.ex.
 */
export function ForgePullPanel({
  canPull,
  packCost,
  initialCredits,
  oddsLabel,
}: {
  canPull: boolean;
  packCost: number;
  initialCredits: number;
  oddsLabel: string;
}) {
  const router = useRouter();
  const { balance, scope, scopeWallet, seedBalance } = useWallet();
  const [localCredits, setLocalCredits] = useState(initialCredits);
  const credits = scope === "forge_panel" && balance != null ? balance : localCredits;

  useEffect(() => {
    scopeWallet("forge_panel");
    seedBalance(initialCredits);
  }, [initialCredits, scopeWallet, seedBalance]);

  const [busy, setBusy] = useState(false);
  const [navigating, setNavigating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<PullResponse["pull"] | null>(null);
  const [batchId, setBatchId] = useState<string | null>(null);

  async function openPack() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/forge/pull", { method: "POST" });
      const data = (await res.json()) as PullResponse & { error?: string };
      if (!res.ok) {
        setError(
          data.error === "insufficient_credits"
            ? "Not enough credits."
            : data.error === "rotation_exhausted"
              ? "Featured cases are empty — browse all collections or wait for the next banner."
              : data.error === "sold_out"
                ? "Every sealed case is empty."
                : "Pull failed. Try again.",
        );
        return;
      }
      setResult(data.pull);
      setBatchId(data.batch.id);
      setLocalCredits(data.creditsRemaining);
      broadcastCreditBalance(data.creditsRemaining);
      setNavigating(true);
      router.push(data.openingPath ?? `/forge/packs/${data.pull.collectibleId}`);
    } catch {
      setError("Network error. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section id="open-pack" className="mt-8 scroll-mt-24 rounded-2xl border border-edge bg-panel p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold">Open a pack</h2>
          <p className="mt-1 max-w-xl text-xs text-gray-500">{oddsLabel}</p>
        </div>
        <button
          onClick={openPack}
          disabled={busy || navigating || !canPull || credits < packCost}
          className="rounded-lg bg-neon px-6 py-3 font-medium text-white shadow-glow transition hover:bg-neonSoft disabled:cursor-not-allowed disabled:opacity-50"
        >
          {busy ? "Opening…" : navigating ? "Entering reveal…" : `Open pack — ${packCost} credits`}
        </button>
      </div>

      {credits < packCost && (
        <div className="mt-4 p-3.5 rounded-xl bg-ink/60 border border-edge/60 flex items-center justify-between text-xs gap-3">
          <div className="text-gray-450 leading-relaxed">
            <span className="text-gold font-semibold">Out of Credits:</span> You currently have {credits.toLocaleString()} credits. A pack pull requires {packCost.toLocaleString()} credits.
          </div>
          <Link
            href="/forge/credits?returnTo=%2Fforge"
            className="rounded-lg bg-neon px-3.5 py-1.5 font-medium text-white shadow-glow hover:bg-neonSoft transition text-[11px] whitespace-nowrap"
          >
            Claim Free Refill
          </Link>
        </div>
      )}

      {error && (
        <div className="mt-4 text-sm text-ur flex flex-wrap items-center gap-1.5 font-medium">
          <span>{error}</span>
          {error.includes("credits") && (
            <Link href="/forge/credits?returnTo=%2Fforge" className="text-neonSoft hover:underline ml-1">
              Go to Drip Station →
            </Link>
          )}
        </div>
      )}

      {result && (
        <div className="mt-6 flex items-center gap-4 rounded-xl border border-edge bg-ink p-4">
          <div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-lg bg-panelMuted">
            {result.imageUrl && (
              <Image src={result.imageUrl} alt={result.characterName} fill unoptimized className="object-cover" />
            )}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <TierChip tier={result.tier} />
              <span className="text-xs text-gray-500">New pull</span>
            </div>
            <p className="mt-1 font-semibold text-white">{result.displayName}</p>
            <p className="text-xs text-gray-500">Opening your pack...</p>
            {batchId && (
              <Link
                href={`/forge/packs/${result.collectibleId}`}
                className="mt-1 inline-block text-xs text-neonSoft hover:underline"
              >
                Go to pack opening
              </Link>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

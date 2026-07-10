"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { AvatarImage } from "./AvatarImage";
import { isGeneratedAvatarUrl } from "@/lib/batches/client/preload-policy";

interface SellableItem {
  collectibleId: string;
  displayName?: string | null;
  imageUrl?: string | null;
  referenceImageUrl?: string | null;
}

/** Create-auction form posting to /api/marketplace/auctions (Marketplace.create_auction). */
export function SellForm({ sellable, preselect }: { sellable: SellableItem[]; preselect: string | null }) {
  const router = useRouter();
  const [selected, setSelected] = useState<string | null>(
    preselect && sellable.some((s) => s.collectibleId === preselect) ? preselect : sellable[0]?.collectibleId ?? null,
  );
  const [startPrice, setStartPrice] = useState(100);
  const [days, setDays] = useState(7);
  const [busy, setBusy] = useState(false);
  const [navigating, setNavigating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    if (!selected) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/marketplace/auctions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          collectibleId: selected,
          startPrice,
          durationSeconds: days * 24 * 3600,
        }),
      });
      const data = (await res.json()) as { error?: string; characterId?: string; id?: string };
      if (!res.ok) {
        setError(data.error ?? "Failed to create listing.");
        return;
      }
      setNavigating(true);
      router.push(`/marketplace/characters/${data.characterId}/listings/${data.id}`);
    } catch {
      setError("Network error.");
    } finally {
      setBusy(false);
    }
  }

  if (sellable.length === 0) {
    return (
      <p className="mt-8 rounded-xl border border-dashed border-edge bg-panel/50 p-6 text-center text-sm text-gray-500">
        No sellable avatars. Open packs in the Forge first.
      </p>
    );
  }

  return (
    <div className="mt-8 space-y-6">
      <div>
        <label className="block text-sm text-gray-400">Select an avatar</label>
        <div className="mt-2 grid grid-cols-3 gap-3 sm:grid-cols-4">
          {sellable.map((s) => (
            <button
              key={s.collectibleId}
              onClick={() => setSelected(s.collectibleId)}
              className={`overflow-hidden rounded-lg border-2 ${
                selected === s.collectibleId ? "border-neon" : "border-edge"
              }`}
            >
              <div className="relative aspect-square bg-panelMuted">
                <AvatarImage
                  key={s.imageUrl ?? s.collectibleId}
                  src={s.imageUrl}
                  fallbackSrc={isGeneratedAvatarUrl(s.imageUrl) ? null : s.referenceImageUrl}
                  allowFallback={!isGeneratedAvatarUrl(s.imageUrl)}
                  alt={s.displayName ?? ""}
                />
              </div>
            </button>
          ))}
        </div>
      </div>

      <div className="flex gap-4">
        <div>
          <label className="block text-sm text-gray-400">Start price</label>
          <input
            type="number"
            min={1}
            value={startPrice}
            onChange={(e) => setStartPrice(Number(e.target.value))}
            className="mt-1 w-32 rounded-md border border-edge bg-ink px-3 py-2 text-sm text-white"
          />
        </div>
        <div>
          <label className="block text-sm text-gray-400">Duration (days)</label>
          <input
            type="number"
            min={1}
            max={30}
            value={days}
            onChange={(e) => setDays(Number(e.target.value))}
            className="mt-1 w-24 rounded-md border border-edge bg-ink px-3 py-2 text-sm text-white"
          />
        </div>
      </div>

      {error && <p className="text-sm text-ur">{error}</p>}

      <button
        onClick={submit}
        disabled={busy || navigating || !selected || startPrice < 1}
        className="rounded-lg bg-neon px-6 py-3 font-medium text-white shadow-glow transition hover:bg-neonSoft disabled:opacity-50"
      >
        {busy ? "Listing…" : navigating ? "Opening listing…" : "Create listing"}
      </button>
    </div>
  );
}

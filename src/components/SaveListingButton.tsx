"use client";

import { useState } from "react";

/**
 * Save/unsave a marketplace listing (bookmark without bidding).
 * Posts to /api/marketplace/characters/:c/auctions/:a/saved. Optimistic toggle.
 */
export function SaveListingButton({
  characterId,
  auctionId,
  initialSaved,
}: {
  characterId: string;
  auctionId: string;
  initialSaved: boolean;
}) {
  const [saved, setSaved] = useState(initialSaved);
  const [busy, setBusy] = useState(false);

  async function toggle() {
    setBusy(true);
    const optimistic = !saved;
    setSaved(optimistic);
    try {
      const res = await fetch(
        `/api/marketplace/characters/${characterId}/auctions/${auctionId}/saved`,
        { method: "POST" },
      );
      if (res.ok) {
        const data = (await res.json()) as { saved: boolean };
        setSaved(data.saved);
      } else {
        setSaved(!optimistic); // revert
      }
    } catch {
      setSaved(!optimistic);
    } finally {
      setBusy(false);
    }
  }

  return (
    <button
      onClick={toggle}
      disabled={busy}
      aria-pressed={saved}
      className={`rounded-lg border px-4 py-2 text-sm font-medium transition disabled:opacity-50 ${
        saved
          ? "border-gold/60 bg-gold/10 text-gold"
          : "border-edge text-gray-300 hover:border-neon hover:text-white"
      }`}
    >
      {saved ? "★ Saved" : "☆ Save"}
    </button>
  );
}

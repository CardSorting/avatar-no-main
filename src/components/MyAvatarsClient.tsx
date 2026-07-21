"use client";

import { useState } from "react";
import Link from "@/components/Link";
import { AvatarImage } from "./AvatarImage";
import { TierChip } from "./TierChip";
import { TcgCardFrame } from "./TcgCardFrame";
import { isGeneratedAvatarUrl } from "@/lib/batches/client/preload-policy";
import type { RarityTier } from "@/lib/types";

export interface CollectionItem {
  collectibleId: string;
  characterId?: string;
  variationId?: string;
  displayName?: string | null;
  characterName?: string | null;
  variationName?: string | null;
  imageUrl?: string | null;
  referenceImageUrl?: string | null;
  gachaTier?: RarityTier;
  listingStatus: string;
  listingStatusLabel: string;
  actionLabel: string;
  auctionId?: string;
  listingPath?: string;
}

export function MyAvatarsClient({ items }: { items: CollectionItem[] }) {
  const [selectedItem, setSelectedItem] = useState<CollectionItem | null>(null);

  return (
    <div>
      {items.length === 0 ? (
        <p className="mt-8 rounded-xl border border-dashed border-edge bg-panel/50 p-8 text-center text-sm text-gray-500">
          No avatars yet. Open packs in the <Link href="/forge" className="text-neonSoft hover:underline">Forge</Link>.
        </p>
      ) : (
        <div className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {items.map((item) => {
            const tier: RarityTier = item.gachaTier || "r";
            const charName = item.characterName || item.displayName || "Avatar";
            const varName = item.variationName || "Standard";

            return (
              <div
                key={item.collectibleId}
                className="group overflow-hidden rounded-xl border border-edge bg-panel transition hover:border-gold/60"
              >
                <div
                  className="relative aspect-square cursor-pointer bg-panelMuted"
                  onClick={() => setSelectedItem(item)}
                >
                  <AvatarImage
                    key={item.imageUrl ?? item.collectibleId}
                    src={item.imageUrl}
                    fallbackSrc={isGeneratedAvatarUrl(item.imageUrl) ? null : item.referenceImageUrl}
                    allowFallback={!isGeneratedAvatarUrl(item.imageUrl)}
                    alt={item.displayName ?? ""}
                    sizes="(max-width: 640px) 50vw, 25vw"
                    className="transition group-hover:scale-105"
                  />
                  <div className="absolute left-2 top-2">
                    <TierChip tier={tier} />
                  </div>
                  <span className="absolute right-2 top-2 rounded bg-black/75 px-1.5 py-0.5 text-[10px] text-gray-200 backdrop-blur">
                    {item.listingStatusLabel}
                  </span>
                </div>

                <div className="p-3">
                  <p className="truncate text-sm font-medium text-white" title={item.displayName ?? ""}>
                    {item.displayName}
                  </p>

                  <div className="mt-3 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedItem(item)}
                      className="rounded-md border border-white/10 bg-black/40 px-2.5 py-1 text-xs text-gold hover:border-gold/40 hover:bg-black/60 transition"
                    >
                      🎴 Card View
                    </button>

                    {item.listingStatus === "owned" ? (
                      <Link
                        href={`/marketplace/sell?item=${item.collectibleId}`}
                        className="rounded-md bg-neon px-3 py-1 text-xs font-medium text-white hover:bg-neonSoft"
                      >
                        Sell
                      </Link>
                    ) : item.listingPath ? (
                      <Link href={item.listingPath} className="text-xs text-neonSoft hover:underline">
                        {item.actionLabel}
                      </Link>
                    ) : (
                      <span className="text-xs text-gray-500">{item.actionLabel}</span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* TCG Card Detail Modal */}
      {selectedItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm animate-fadeIn"
          onClick={() => setSelectedItem(null)}
        >
          <div
            className="relative max-h-[90vh] overflow-y-auto rounded-2xl border border-edge bg-panel p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setSelectedItem(null)}
              className="absolute right-4 top-4 rounded-full bg-black/50 p-2 text-gray-400 hover:text-white"
            >
              ✕
            </button>

            <h2 className="mb-4 text-center text-lg font-bold text-white">
              TCG Card & Avatar Specs
            </h2>

            <TcgCardFrame
              avatarUrl={selectedItem.imageUrl ?? selectedItem.referenceImageUrl ?? null}
              characterName={selectedItem.characterName || selectedItem.displayName || "Avatar"}
              variationName={selectedItem.variationName || "Standard"}
              tier={selectedItem.gachaTier || "r"}
              collectibleId={selectedItem.collectibleId}
            />
          </div>
        </div>
      )}
    </div>
  );
}

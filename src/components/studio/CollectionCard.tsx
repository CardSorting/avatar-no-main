"use client";

import Link from "@/components/Link";
import { AvatarImage } from "@/components/AvatarImage";
import type { CollectionBrowseRow } from "@/lib/studio/types";

export function CollectionCard({ collection }: { collection: CollectionBrowseRow }) {
  const progress = collection.graduationProgress;
  const soldOut = collection.status === "graduated" || collection.sharesSold >= collection.sharesCap;
  const endingSoon = !soldOut && collection.sharesCap - collection.sharesSold <= 10;

  return (
    <Link
      href={`/studio/collections/${collection.id}`}
      className="group block overflow-hidden rounded-2xl border border-edge bg-panel transition hover:border-neon/60"
    >
      <div className="relative aspect-square">
        <AvatarImage src={collection.coverImageUrl} alt={collection.title} sizes="(max-width:768px) 50vw, 25vw" />
        {collection.status === "graduated" && (
          <span className="absolute left-2 top-2 rounded-full bg-neon/90 px-2 py-0.5 text-[10px] font-bold text-white">
            GRADUATED
          </span>
        )}
        {endingSoon && (
          <span className="absolute right-2 top-2 rounded-full bg-amber-500/90 px-2 py-0.5 text-[10px] font-bold text-black">
            ENDING SOON
          </span>
        )}
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-ink/90 to-transparent p-3 pt-8">
          <p className="truncate text-sm font-semibold">{collection.title}</p>
          <p className="truncate text-xs text-gray-400">by {collection.creatorName}</p>
        </div>
      </div>
      <div className="space-y-2 p-3">
        <div className="flex items-center justify-between text-xs">
          <span className="text-gray-400">Market cap</span>
          <span className="font-medium text-neonSoft">{collection.marketCapCredits.toLocaleString()} cr</span>
        </div>
        <div className="flex items-center justify-between text-xs">
          <span className="text-gray-400">{soldOut ? "Status" : "Mint price"}</span>
          <span className="font-medium">
            {soldOut ? collection.status : `${collection.currentMintPrice} cr`}
          </span>
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-panelMuted">
          <div className="h-full rounded-full bg-neon transition-all" style={{ width: `${progress}%` }} />
        </div>
        <p className="text-[10px] text-gray-500">
          {collection.sharesSold}/{collection.sharesCap} · FDV ~{collection.fdvEstimate.toLocaleString()} cr
          {(collection.likesCount ?? 0) > 0 && ` · ${collection.likesCount} likes`}
        </p>
      </div>
    </Link>
  );
}

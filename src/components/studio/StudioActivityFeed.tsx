"use client";

import Link from "@/components/Link";
import { AvatarImage } from "@/components/AvatarImage";
import type { RecentMint } from "@/lib/studio/types";

export function StudioActivityFeed({ mints }: { mints: RecentMint[] }) {
  if (mints.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-edge bg-panelMuted px-4 py-8 text-center text-sm text-gray-500">
        No mints yet — be the first backer.
      </p>
    );
  }

  return (
    <ul className="space-y-2">
      {mints.map((m) => (
        <li key={m.id}>
          <Link
            href={`/studio/collections/${m.collectionId}`}
            className="flex items-center gap-3 rounded-xl border border-edge bg-panel p-3 transition hover:border-neon/40"
          >
            <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded-lg">
              <AvatarImage
                src={m.variantImageUrl ?? m.coverImageUrl}
                alt={m.collectionTitle}
                sizes="40px"
              />
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{m.collectionTitle}</p>
              <p className="text-xs text-gray-500">
                {m.minterName} minted #{m.shareIndex} · {m.mintPriceLabel}
              </p>
            </div>
            <span className="shrink-0 text-xs text-gray-500">{m.timeAgoLabel}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

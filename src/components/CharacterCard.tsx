import Image from "next/image";
import type { BannerCharacter } from "@/lib/types";

/** Character collection card with stock status. Mirrors gacha_components.ex card. */
export function CharacterCard({ character }: { character: BannerCharacter }) {
  return (
    <div className="group overflow-hidden rounded-xl border border-edge bg-panel transition hover:border-neon">
      <div className="relative aspect-square bg-panelMuted">
        {character.imageUrl ? (
          // The portrait route streams PNGs from backend/priv/gacha/media.
          <Image
            src={character.imageUrl}
            alt={character.name}
            fill
            sizes="(max-width: 640px) 50vw, 25vw"
            className={`object-cover transition group-hover:scale-105 ${
              character.exhausted ? "opacity-40 grayscale" : ""
            }`}
            unoptimized
          />
        ) : (
          <div className="flex h-full items-center justify-center text-xs text-gray-600">
            No portrait
          </div>
        )}
        <span
          className={`absolute right-2 top-2 rounded px-1.5 py-0.5 text-[10px] font-semibold ${
            character.exhausted ? "bg-black/70 text-gray-400" : "bg-neon/80 text-white"
          }`}
        >
          {character.statusLabel}
        </span>
      </div>
      <div className="p-3">
        <p className="truncate text-sm font-medium text-white" title={character.name}>
          {character.name}
        </p>
        <p className="truncate text-xs text-gray-500">{character.categoryLabel ?? character.category}</p>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-edge">
          <div
            className="h-full bg-neon"
            style={{ width: `${Math.max(0, Math.min(100, character.stockPercent))}%` }}
          />
        </div>
        <p className="mt-1 text-[11px] text-gray-500">{character.stockLabel}</p>
      </div>
    </div>
  );
}

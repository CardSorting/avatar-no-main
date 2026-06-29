import { PortraitImage } from "@/components/PortraitImage";
import Link from "@/components/Link";
import type { BannerCharacter } from "@/lib/types";

const BANNER_BADGE_CLASS: Record<NonNullable<BannerCharacter["bannerStatus"]>, string> = {
  featured: "bg-neon/90 text-white",
  up_next: "bg-gold/20 text-gold",
  waiting: "bg-black/70 text-gray-400",
  sold_out: "bg-black/70 text-gray-400",
};

/** Character collection card with stock + optional banner rotation status. */
export function CharacterCard({
  character,
  href,
}: {
  character: BannerCharacter;
  href?: string;
}) {
  const bannerBadge = character.bannerStatus ? character.bannerStatusLabel : null;
  const stockBadge = character.statusLabel;

  const card = (
    <div className="group overflow-hidden rounded-xl border border-edge bg-panel transition hover:border-neon">
      <div className="relative aspect-square bg-panelMuted">
        {character.imageUrl ? (
          <PortraitImage
            src={character.imageUrl}
            alt={character.name}
            sizes="(max-width: 640px) 50vw, 25vw"
            className={`object-cover transition group-hover:scale-105 ${
              character.exhausted ? "opacity-40 grayscale" : ""
            }`}
          />
        ) : (
          <div className="flex h-full items-center justify-center text-xs text-gray-600">No portrait</div>
        )}
        <div className="absolute right-2 top-2 flex flex-col items-end gap-1">
          {bannerBadge && character.bannerStatus && (
            <span
              className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${BANNER_BADGE_CLASS[character.bannerStatus]}`}
            >
              {bannerBadge}
            </span>
          )}
          <span
            className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
              character.exhausted ? "bg-black/70 text-gray-400" : "bg-neon/80 text-white"
            }`}
          >
            {stockBadge}
          </span>
        </div>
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

  if (href) {
    return (
      <Link href={href} className="block">
        {card}
      </Link>
    );
  }

  return card;
}

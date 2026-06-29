import Link from "@/components/Link";
import { AvatarImage } from "@/components/AvatarImage";
import type { PublicCollectionEntry } from "@/lib/studio/discovery";

export function DiscoverEntryCard({ entry }: { entry: PublicCollectionEntry }) {
  const href = entry.studioCollectionId
    ? `/studio/collections/${entry.studioCollectionId}`
    : `/studio/creators/${entry.creatorId}`;
  const progress =
    entry.sharesCap > 0 ? Math.min(100, Math.round((entry.sharesSold / entry.sharesCap) * 100)) : 0;
  const soldOut = entry.sharesSold >= entry.sharesCap;

  return (
    <Link
      href={href}
      className="group block overflow-hidden rounded-2xl border border-edge bg-panel transition hover:border-neon/60"
    >
      <div className="relative aspect-square">
        <AvatarImage src={entry.coverImageUrl} alt={entry.title} sizes="(max-width:768px) 50vw, 25vw" />
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-ink/90 to-transparent p-3 pt-8">
          <p className="truncate text-sm font-semibold">{entry.title}</p>
          <p className="truncate text-xs text-gray-400">by {entry.creatorName}</p>
        </div>
      </div>
      <div className="space-y-2 p-3">
        <p className="line-clamp-2 text-xs text-gray-500">{entry.subtitle}</p>
        <div className="flex items-center justify-between text-xs">
          <span className="text-gray-400">Market cap</span>
          <span className="font-medium text-neonSoft">{entry.marketCapCredits.toLocaleString()} cr</span>
        </div>
        <div className="flex items-center justify-between text-xs">
          <span className="text-gray-400">{soldOut ? "Status" : "Supply"}</span>
          <span className="font-medium">
            {entry.sharesSold}/{entry.sharesCap}
            {entry.likesCount > 0 && (
              <span className="ml-2 text-gray-500">♥ {entry.likesCount}</span>
            )}
          </span>
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-panelMuted">
          <div className="h-full rounded-full bg-neon transition-all" style={{ width: `${progress}%` }} />
        </div>
        {entry.tags.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {entry.tags.slice(0, 3).map((tag) => (
              <span key={tag} className="rounded-full bg-panelMuted px-2 py-0.5 text-[10px] text-gray-500">
                {tag}
              </span>
            ))}
          </div>
        )}
      </div>
    </Link>
  );
}

import { PortraitImage } from "@/components/PortraitImage";
import Link from "@/components/Link";
import type { CharacterHub } from "@/lib/marketplace";
import { LandingSectionHeader } from "./LandingSectionHeader";

function formatTimeLeft(endsAt: unknown): string | null {
  if (typeof endsAt !== "string") return null;
  const ms = new Date(endsAt).getTime() - Date.now();
  if (ms <= 0) return null;
  const mins = Math.ceil(ms / 60000);
  if (mins < 60) return `${mins}m left`;
  return `${Math.floor(mins / 60)}h ${mins % 60}m left`;
}

/** Trending hubs, ending-soon urgency, and recent sales — Blur/OpenSea discovery pattern. */
export function LandingMarketPreview({
  trending,
  sales,
  endingSoon,
  listingsCount,
}: {
  trending: CharacterHub[];
  sales: Array<Record<string, unknown>>;
  endingSoon: Array<Record<string, unknown>>;
  listingsCount: number;
}) {
  const hasTrending = trending.length > 0;
  const hasSales = sales.length > 0;
  const hasEndingSoon = endingSoon.length > 0;

  if (!hasTrending && !hasSales && !hasEndingSoon) {
    return (
      <section id="marketplace" className="scroll-mt-28 mt-14">
        <LandingSectionHeader
          eyebrow="Marketplace"
          title="Character-centric auctions"
          description="Listings live on collection pages with floor price and bid escrow—ready when the first auction goes live."
          action={{ href: "/marketplace", label: "Browse marketplace" }}
        />
        <div className="rounded-2xl border border-dashed border-edge bg-panel/40 px-6 py-10 text-center">
          <p className="text-sm text-gray-400">No active listings yet. Pull avatars in the Forge, then list from your inventory.</p>
          <div className="mt-4 flex flex-wrap justify-center gap-3">
            <Link href="/forge" className="rounded-lg bg-neon px-4 py-2 text-sm font-medium text-white hover:bg-neonSoft">
              Open the Forge
            </Link>
            <Link
              href="/marketplace/sell"
              className="rounded-lg border border-edge px-4 py-2 text-sm font-medium text-gray-200 hover:border-neon"
            >
              List an avatar
            </Link>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section id="marketplace" className="scroll-mt-28 mt-14">
      <LandingSectionHeader
        eyebrow="Marketplace"
        title="Trending collections & recent sales"
        description="Discovery is collection-first: floor price, active auctions, and sale history per character hub."
        action={{ href: "/marketplace", label: "View marketplace" }}
      />

      {listingsCount > 0 && (
        <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
          <MarketStat label="Collections listed" value={String(listingsCount)} />
          <MarketStat label="Ending soon" value={String(endingSoon.length)} accent={hasEndingSoon} />
          <MarketStat label="Recent sales" value={String(sales.length)} className="col-span-2 sm:col-span-1" />
        </div>
      )}

      {hasEndingSoon && (
        <div className="mb-6 rounded-xl border border-gold/30 bg-gold/5 p-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-gold">Closing soon</h3>
            <Link href="/marketplace" className="text-xs text-gold/80 hover:text-gold">
              View all →
            </Link>
          </div>
          <ul className="space-y-2">
            {endingSoon.slice(0, 3).map((a) => (
              <li key={String(a.id)}>
                <Link
                  href={`/marketplace/characters/${String(a.characterId)}`}
                  className="flex items-center justify-between gap-3 rounded-lg border border-edge/60 bg-panel/60 px-3 py-2 text-sm transition hover:border-gold/40"
                >
                  <span className="min-w-0 truncate text-gray-200">
                    {String(a.title ?? a.characterName ?? "Listing")}
                  </span>
                  <span className="shrink-0 text-xs font-medium text-gold">{formatTimeLeft(a.endsAt) ?? "Soon"}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-5">
        <div className="lg:col-span-3">
          <h3 className="mb-3 text-sm font-medium text-gray-400">Collections with listings</h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {(hasTrending ? trending : []).slice(0, 4).map((hub) => (
              <Link
                key={hub.characterId}
                href={`/marketplace/characters/${hub.characterId}`}
                className="group flex gap-3 rounded-xl border border-edge bg-panel p-3 transition hover:border-neon"
              >
                <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-lg bg-panelMuted">
                  {hub.imageUrl && (
                    <PortraitImage
                      src={hub.imageUrl}
                      alt=""
                      sizes="64px"
                      className="object-cover transition group-hover:scale-105"
                    />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-white">{hub.characterName}</p>
                  <p className="mt-1 text-xs text-gray-500">
                    {hub.activeAuctions} active
                    {hub.floorPrice != null && (
                      <>
                        {" · "}
                        <span className="text-gold">Floor {hub.floorPrice}</span>
                      </>
                    )}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </div>

        {hasSales && (
          <div className="lg:col-span-2">
            <h3 className="mb-3 text-sm font-medium text-gray-400">Recent sales</h3>
            <ul className="space-y-2">
              {sales.slice(0, 6).map((s) => (
                <li key={String(s.id)}>
                  <Link
                    href={`/marketplace/characters/${String(s.characterId)}`}
                    className="flex items-center justify-between gap-3 rounded-xl border border-edge bg-panel px-4 py-3 text-sm transition hover:border-neon/40"
                  >
                    <span className="min-w-0 truncate text-gray-200">
                      {String(s.title ?? s.characterName ?? "Sale")}
                    </span>
                    <span className="shrink-0 font-semibold tabular-nums text-gold">
                      {String(s.currentBid ?? s.finalPrice ?? "—")}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}

function MarketStat({
  label,
  value,
  accent,
  className = "",
}: {
  label: string;
  value: string;
  accent?: boolean;
  className?: string;
}) {
  return (
    <div
      className={`rounded-xl border border-edge bg-panel px-4 py-3 ${accent ? "border-gold/30 bg-gold/5" : ""} ${className}`}
    >
      <p className="text-[10px] uppercase tracking-wide text-gray-600">{label}</p>
      <p className={`mt-1 text-xl font-semibold tabular-nums ${accent ? "text-gold" : "text-white"}`}>{value}</p>
    </div>
  );
}

import Link from "next/link";
import Image from "next/image";
import { browseHubs, recentSales } from "@/lib/marketplace";
import { ensureHydrated } from "@/lib/store";

/**
 * Marketplace browse page. Replaces AvatarBackendWeb.MarketplaceLive (/marketplace).
 * Shows every character collection (OpenSea-style) with live auction stats,
 * reading the ported marketplace domain directly.
 */
export const dynamic = "force-dynamic";

export default async function MarketplacePage() {
  await ensureHydrated();
  const hubs = browseHubs();
  const withListings = hubs.filter((h) => h.activeAuctions > 0);
  const sales = recentSales(8);
  // Show active hubs first; fall back to a sample of the catalog so the grid is
  // never empty on a fresh install.
  const display = (withListings.length > 0 ? withListings : hubs).slice(0, 24);

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Marketplace</h1>
          <p className="mt-1 text-sm text-gray-400">
            Character-hub auctions with escrow bids. {withListings.length} collections with active
            listings.
          </p>
        </div>
        <Link href="/marketplace/my" className="text-sm text-neonSoft hover:underline">
          My activity →
        </Link>
      </div>

      <section className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
        {display.map((hub) => (
          <Link
            key={hub.characterId}
            href={`/marketplace/characters/${hub.characterId}`}
            className="group overflow-hidden rounded-xl border border-edge bg-panel transition hover:border-neon"
          >
            <div className="relative aspect-square bg-panelMuted">
              {hub.imageUrl && (
                <Image
                  src={hub.imageUrl}
                  alt={hub.characterName}
                  fill
                  sizes="(max-width: 640px) 50vw, 25vw"
                  unoptimized
                  className="object-cover transition group-hover:scale-105"
                />
              )}
            </div>
            <div className="p-3">
              <p className="truncate text-sm font-medium text-white">{hub.characterName}</p>
              <p className="mt-1 text-xs text-gray-500">
                {hub.activeAuctions > 0
                  ? `${hub.activeAuctions} active · floor ${hub.floorPrice}`
                  : "No active listings"}
              </p>
            </div>
          </Link>
        ))}
      </section>

      {sales.length > 0 && (
        <section className="mt-10">
          <h2 className="mb-4 text-lg font-semibold">Recent sales</h2>
          <ul className="space-y-2">
            {sales.map((s) => (
              <li
                key={String(s.id)}
                className="flex justify-between rounded-lg border border-edge bg-panel px-4 py-2 text-sm"
              >
                <span>{String(s.title ?? s.characterName)}</span>
                <span className="text-gold">{String(s.currentBid)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

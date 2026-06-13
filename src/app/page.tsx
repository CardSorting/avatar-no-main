import Link from "next/link";
import { currentBanner } from "@/lib/gacha/rotation";
import { recentPulls, liveStats } from "@/lib/gacha/activity";
import { CharacterCard } from "@/components/CharacterCard";

/**
 * Landing page. Replaces AvatarBackendWeb.LandingLive (/).
 * Persona grid + featured banner teaser + live pull feed.
 *
 * This is a server component reading the gacha domain directly (no HTTP hop) —
 * the LiveView equivalent of mounting with forge/banner context.
 */
export const dynamic = "force-dynamic";

export default function LandingPage() {
  const banner = currentBanner();
  const stats = liveStats();
  const pulls = recentPulls(8);
  const featured = banner.characters.slice(0, 12);

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      {/* Hero */}
      <section className="rounded-2xl border border-edge bg-gradient-to-br from-panel to-ink p-8 shadow-glow">
        <p className="text-xs uppercase tracking-[0.3em] text-neonSoft">{banner.cycleLabel}</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">
          {banner.headline}
        </h1>
        <p className="mt-3 max-w-2xl text-gray-400">{banner.subheadline}</p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link
            href="/forge"
            className="rounded-lg bg-neon px-5 py-2.5 font-medium text-white shadow-glow transition hover:bg-neonSoft"
          >
            Open the Forge
          </Link>
          <Link
            href="/marketplace"
            className="rounded-lg border border-edge px-5 py-2.5 font-medium text-gray-200 transition hover:border-neon"
          >
            Browse Marketplace
          </Link>
        </div>
        <dl className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-4">
          <Stat label="Cards remaining" value={stats.cardsRemaining.toLocaleString()} />
          <Stat label="Total cards" value={stats.totalCards.toLocaleString()} />
          <Stat label="Characters" value={stats.characters.toLocaleString()} />
          <Stat label="Live collections" value={stats.featuredLive.toLocaleString()} />
        </dl>
      </section>

      {/* Rates */}
      <section className="mt-6 rounded-xl border border-edge bg-panel p-4 text-sm text-gray-300">
        <span className="text-gray-500">Pull rates: </span>
        {banner.rateTable.label}
      </section>

      {/* Persona grid */}
      <section className="mt-10">
        <h2 className="mb-4 text-lg font-semibold">Featured collections</h2>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {featured.map((c) => (
            <CharacterCard key={c.id} character={c} />
          ))}
        </div>
      </section>

      {/* Live pull feed */}
      <section className="mt-10">
        <h2 className="mb-4 text-lg font-semibold">Live pulls</h2>
        {pulls.length === 0 ? (
          <p className="rounded-xl border border-dashed border-edge bg-panel/50 p-6 text-center text-sm text-gray-500">
            No pulls yet — be the first to open a pack in the Forge.
          </p>
        ) : (
          <ul className="flex flex-wrap gap-2">
            {pulls.map((p) => (
              <li
                key={p.id}
                className="rounded-lg border border-edge bg-panel px-3 py-2 text-xs text-gray-300"
              >
                <span className="text-white">{p.displayName}</span>
                <span className="ml-2 text-gray-500">{p.timeAgoLabel}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-edge bg-panel/60 p-3">
      <dt className="text-xs text-gray-500">{label}</dt>
      <dd className="mt-1 text-xl font-semibold text-white">{value}</dd>
    </div>
  );
}

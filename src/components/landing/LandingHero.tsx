import Image from "next/image";
import Link from "@/components/Link";
import { HeroCountdownStat } from "@/components/landing/HeroCountdownStat";
import { BRAND } from "@/lib/branding";
import type { BannerCharacter, LiveStats, RotationBanner, SessionUser } from "@/lib/types";

const HERO_SPLASH = "/hero-splash.png";

export function LandingHero({
  stats,
  banner,
  packCost,
  cardsPerCase,
  user,
}: {
  stats: LiveStats;
  banner: RotationBanner;
  spotlight?: BannerCharacter | null;
  packCost: number;
  cardsPerCase: number;
  user: SessionUser | null;
}) {
  const poolPct =
    stats.totalCards > 0 ? Math.round((stats.cardsRemaining / stats.totalCards) * 1000) / 10 : 0;

  return (
    <section
      id="landing-hero"
      className="landing-hero scroll-mt-28 relative overflow-hidden rounded-2xl border border-edge shadow-glow"
    >
      <div className="absolute inset-0 bg-gradient-to-br from-neon/10 via-panel to-ink" />
      <div className="landing-grid absolute inset-0 opacity-30" aria-hidden />

      <div className="pointer-events-none absolute inset-0 lg:inset-y-0 lg:left-auto lg:right-0 lg:w-[52%]">
        <Image
          src={HERO_SPLASH}
          alt=""
          fill
          priority
          sizes="(min-width: 1024px) 52vw, 100vw"
          className="object-cover object-[65%_center] lg:object-center"
        />
        <div
          className="absolute inset-0 bg-gradient-to-r from-panel via-panel/90 to-panel/40 lg:via-panel/70 lg:to-transparent"
          aria-hidden
        />
        <div className="absolute inset-0 bg-gradient-to-t from-ink/70 via-ink/20 to-transparent lg:from-ink/50 lg:via-transparent lg:to-ink/20" aria-hidden />
      </div>

      <div className="relative p-8 lg:max-w-[58%] lg:p-12">
        <p className="text-[10px] font-semibold uppercase tracking-[0.35em] text-neonSoft">{BRAND.name}</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Badge>Sealed inventory</Badge>
          <Badge>AI forged</Badge>
          <Badge>Featured rotation</Badge>
          <Badge>Character hubs</Badge>
        </div>

        <h1 className="mt-5 max-w-3xl text-3xl font-semibold leading-[1.12] tracking-tight sm:text-4xl lg:text-[2.85rem]">
          Pull unique avatars from{" "}
          <span className="bg-gradient-to-r from-neonSoft via-white to-neonSoft bg-clip-text text-transparent">
            sealed gacha cases
          </span>
          , then trade by character.
        </h1>
        <p className="mt-4 max-w-2xl text-base leading-relaxed text-gray-400">
          Three featured collections rotate on a live banner timer. Each pack mints a one-of-a-kind avatar
          instance—then list or bid on OpenSea-style character hub auctions.
        </p>

        <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
          <Link
            href={user ? "/forge" : "/login"}
            className="inline-flex items-center justify-center rounded-xl bg-neon px-6 py-3 text-sm font-semibold text-white shadow-glow transition hover:bg-neonSoft"
          >
            {user ? "Open featured pack" : "Sign in to pull"}
          </Link>
          <Link
            href="#explore"
            className="inline-flex items-center justify-center rounded-xl border border-neon/40 bg-neon/10 px-6 py-3 text-sm font-semibold text-neonSoft transition hover:border-neon"
          >
            View featured banner
          </Link>
          <Link
            href="/marketplace"
            className="inline-flex items-center justify-center rounded-xl border border-edge bg-panel/60 px-6 py-3 text-sm font-semibold text-gray-100 transition hover:border-neon"
          >
            Browse Marketplace
          </Link>
        </div>

        <p className="mt-4 text-xs text-gray-500">
          Packs from <span className="font-medium text-gold">{packCost.toLocaleString()} credits</span>
          {" · "}
          {cardsPerCase.toLocaleString()} cards per sealed case
          {banner.featuredCategoryLabel && (
            <>
              {" · "}
              Now featuring <span className="text-neonSoft">{banner.featuredCategoryLabel}</span>
            </>
          )}
        </p>

        <div className="mt-8 grid gap-4 lg:grid-cols-2">
          <div className="rounded-xl border border-edge/80 bg-ink/40 p-4 backdrop-blur-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-gray-500">Global pool remaining</span>
              <span className="font-medium text-white">
                {stats.cardsRemaining.toLocaleString()} / {stats.totalCards.toLocaleString()} ({poolPct}%)
              </span>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-edge">
              <div
                className="h-full rounded-full bg-gradient-to-r from-neon to-neonSoft transition-all"
                style={{ width: `${Math.max(0, Math.min(100, poolPct))}%` }}
              />
            </div>
            <p className="mt-2 text-[11px] text-gray-600">{banner.pullSummary.statusLabel}</p>
          </div>

          <div className="rounded-xl border border-neon/25 bg-neon/5 p-4">
            <p className="text-[10px] uppercase tracking-wider text-neonSoft">Featured banner pool</p>
            <p className="mt-1 text-sm text-white">{banner.poolSummary.featuredSlotsLabel}</p>
            <p className="mt-1 text-[11px] text-gray-500">{banner.poolSummary.offRotationSlotsLabel} off-banner</p>
          </div>
        </div>

        <dl className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <MiniStat label="Featured live" value={stats.featuredLive.toLocaleString()} />
          <HeroCountdownStat cycleEndsAt={banner.cycleEndsAt} initialSeconds={banner.secondsRemaining} />
          <MiniStat label="Pulls today" value={stats.pullsToday.toLocaleString()} />
          <MiniStat label="Characters" value={stats.characters.toLocaleString()} />
        </dl>
      </div>
    </section>
  );
}

function Badge({ children }: { children: React.ReactNode }) {
  return (
    <span className="rounded-full border border-edge/80 bg-ink/50 px-2.5 py-1 text-[10px] font-medium uppercase tracking-wider text-gray-400">
      {children}
    </span>
  );
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-edge/60 bg-panel/50 px-3 py-2.5">
      <dt className="text-[10px] uppercase tracking-wide text-gray-600">{label}</dt>
      <dd className="mt-0.5 text-lg font-semibold tabular-nums text-white">{value}</dd>
    </div>
  );
}

import type { Metadata } from "next";
import { Suspense } from "react";
import { currentBanner } from "@/lib/gacha/rotation";
import { recentPulls, liveStats } from "@/lib/gacha/activity";
import { loadIndex } from "@/lib/gacha/catalog";
import { packCost } from "@/lib/gacha/pull";
import { browseHubs, recentSales, endingSoonAuctions } from "@/lib/marketplace";
import { currentUser } from "@/lib/firebase/session";
import { ensureHydrated } from "@/lib/store";
import { BRAND, brandTitle } from "@/lib/branding";
import nextDynamic from "next/dynamic";
import { FeaturedBanner } from "@/components/gacha/FeaturedBanner";
import { LandingScrollProgress } from "@/components/landing/LandingScrollProgress";
import { LandingStatsTicker } from "@/components/landing/LandingStatsTicker";
import { LandingSectionNav } from "@/components/landing/LandingSectionNav";
import { LandingHero } from "@/components/landing/LandingHero";
import { LandingGuestPaths } from "@/components/landing/LandingGuestPaths";

const LandingCategoryShowcase = nextDynamic(() =>
  import("@/components/landing/LandingCategoryShowcase").then((mod) => mod.LandingCategoryShowcase)
);
const LandingHotCollections = nextDynamic(() =>
  import("@/components/landing/LandingHotCollections").then((mod) => mod.LandingHotCollections)
);
const LandingLiveSection = nextDynamic(() =>
  import("@/components/landing/LandingLiveSection").then((mod) => mod.LandingLiveSection)
);
const LandingPillars = nextDynamic(() =>
  import("@/components/landing/LandingPillars").then((mod) => mod.LandingPillars)
);
const LandingCatalogExplorer = nextDynamic(() =>
  import("@/components/landing/LandingCatalogExplorer").then((mod) => mod.LandingCatalogExplorer)
);
const LandingRatePanel = nextDynamic(() =>
  import("@/components/landing/LandingRatePanel").then((mod) => mod.LandingRatePanel)
);
const LandingMarketPreview = nextDynamic(() =>
  import("@/components/landing/LandingMarketPreview").then((mod) => mod.LandingMarketPreview)
);
const LandingFinalCta = nextDynamic(() =>
  import("@/components/landing/LandingFinalCta").then((mod) => mod.LandingFinalCta)
);
const LandingFaq = nextDynamic(() =>
  import("@/components/landing/LandingFaq").then((mod) => mod.LandingFaq)
);
const LandingStickyCta = nextDynamic(() =>
  import("@/components/landing/LandingStickyCta").then((mod) => mod.LandingStickyCta)
);

export const metadata: Metadata = {
  title: brandTitle("Sealed Gacha & Character Marketplace"),
  description: BRAND.description,
  openGraph: {
    title: brandTitle(),
    description: BRAND.shortDescription,
  },
};

export const dynamic = "force-dynamic";

function bannerPayload(banner: ReturnType<typeof currentBanner>) {
  return {
    featured: banner.featured,
    upcoming: banner.upcoming,
    featuredCategoryLabel: banner.featuredCategoryLabel,
    cycleLabel: banner.cycleLabel,
    cycleIndex: banner.cycleIndex,
    cycleTotal: banner.cycleTotal,
    secondsRemaining: banner.secondsRemaining,
    cycleEndsAt: banner.cycleEndsAt,
    cycleDurationSeconds: banner.cycleDurationSeconds,
    timeRemaining: banner.timeRemaining,
    spotlightCharacterId: banner.spotlightCharacterId,
    pullSummary: banner.pullSummary,
    poolSummary: banner.poolSummary,
    schedulePreview: banner.schedulePreview,
  };
}

export default async function LandingPage() {
  await ensureHydrated();
  const user = await currentUser();
  const banner = currentBanner();
  const index = loadIndex();
  const stats = liveStats();
  const pulls = recentPulls(8);
  const cost = packCost();
  const cardsPerCase = index.boosterCase.totalCards;

  const roster = banner.characters;
  const featuredIds = banner.featured.map((c) => c.id);

  const liveByCategory: Record<string, number> = {};
  for (const c of banner.characters) {
    if (!c.exhausted) {
      liveByCategory[c.category] = (liveByCategory[c.category] ?? 0) + 1;
    }
  }

  const hubs = browseHubs();
  const withListings = hubs.filter((h) => h.activeAuctions > 0);
  const trending = withListings.slice(0, 4);
  const sales = recentSales(6);
  const endingSoon = endingSoonAuctions(4);

  return (
    <>
      <LandingScrollProgress />
      <LandingStatsTicker
        initialStats={stats}
        cycleEndsAt={banner.cycleEndsAt}
        initialSeconds={banner.secondsRemaining}
        categoryLabel={banner.featuredCategoryLabel}
      />
      <LandingSectionNav />

      <div className="mx-auto max-w-6xl px-4 py-10 pb-24 md:pb-10">
        <LandingHero
          stats={stats}
          banner={banner}
          packCost={cost}
          cardsPerCase={cardsPerCase}
          user={user}
        />

        <LandingGuestPaths user={user} />

        <section id="explore" className="scroll-mt-28 mt-14 space-y-10">
          <FeaturedBanner initial={bannerPayload(banner)} forgeHref={user ? "/forge" : "/login"} />
          <LandingCategoryShowcase categories={index.categories} liveByCategory={liveByCategory} />
          <LandingHotCollections
            characters={roster}
            spotlightId={banner.spotlightCharacterId}
            excludeIds={featuredIds}
          />
        </section>

        <LandingLiveSection
          initialPulls={pulls.map((p) => ({
            id: p.id,
            displayName: p.displayName,
            imageUrl: p.imageUrl,
            timeAgoLabel: p.timeAgoLabel,
            tier: p.tier,
            featuredPull: p.featuredPull,
          }))}
          initialStats={stats}
        />

        <LandingPillars />

        <Suspense fallback={<CatalogSkeleton />}>
          <LandingCatalogExplorer characters={roster} categories={index.categories} />
        </Suspense>

        <LandingRatePanel
          rates={banner.rateTable}
          oddsLabel={banner.pullSummary.oddsLabel}
          effectiveRates={banner.effectiveRates}
        />

        <LandingMarketPreview
          trending={trending}
          sales={sales}
          endingSoon={endingSoon}
          listingsCount={withListings.length}
        />

        <LandingFinalCta packCost={cost} user={user} />
        <LandingFaq />
      </div>

      <LandingStickyCta packCost={cost} signedIn={!!user} />

      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "WebApplication",
            name: BRAND.name,
            applicationCategory: "GameApplication",
            description: BRAND.description,
            offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
          }),
        }}
      />
    </>
  );
}

function CatalogSkeleton() {
  return (
    <section className="mt-14 animate-pulse">
      <div className="mb-6 h-8 w-48 rounded-lg bg-panel" />
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className="aspect-square rounded-xl bg-panel" />
        ))}
      </div>
    </section>
  );
}

import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth/session";
import { currentBanner } from "@/lib/gacha/rotation";
import { recentPulls } from "@/lib/gacha/activity";
import { getUserCredits } from "@/lib/credits";
import { packCost } from "@/lib/gacha/pull";
import { welfareSummary } from "@/lib/gacha/welfare";
import { CharacterCard } from "@/components/CharacterCard";
import { FeaturedBanner } from "@/components/gacha/FeaturedBanner";
import { ForgePullPanel } from "@/components/ForgePullPanel";
import { LiveActivityFeed } from "@/components/LiveActivityFeed";
import { WelfareMeters } from "@/components/WelfareMeters";
import { ensureHydrated } from "@/lib/store";
import { CreditBalanceBadge } from "@/components/CreditBalanceBadge";

export const dynamic = "force-dynamic";

export default async function ForgePage() {
  await ensureHydrated();
  const user = await currentUser();
  if (!user) redirect("/login");

  const banner = currentBanner();
  const { creditsRemaining } = getUserCredits(user.uid);
  const pulls = recentPulls(12);
  const welfare = welfareSummary(user.uid);

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Forge</h1>
          <p className="mt-1 text-sm text-gray-400">{banner.pullSummary.statusLabel}</p>
        </div>
        <div className="text-right">
          <p className="mb-1 text-xs text-gray-500">Your Wallet Balance</p>
          <CreditBalanceBadge credits={creditsRemaining} walletKey={user.uid} size="md" />
        </div>
      </div>

      <div className="mt-8">
        <FeaturedBanner
          initial={{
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
          }}
          showPullHint
          forgeHref="#open-pack"
        />
      </div>

      <ForgePullPanel
        canPull={banner.pullSummary.canPull}
        packCost={packCost()}
        initialCredits={creditsRemaining}
        oddsLabel={banner.pullSummary.oddsLabel}
      />

      <section className="mt-8">
        <h2 className="mb-4 text-lg font-semibold">Your luck</h2>
        <WelfareMeters welfare={welfare} />
      </section>

      <section className="mt-10">
        <h2 className="mb-4 text-lg font-semibold">Live activity</h2>
        <LiveActivityFeed
          initial={pulls.map((p) => ({
            id: p.id,
            displayName: p.displayName,
            imageUrl: p.imageUrl,
            timeAgoLabel: p.timeAgoLabel,
            tier: p.tier,
          }))}
        />
      </section>

      <section className="mt-10">
        <h2 className="mb-4 text-lg font-semibold">All collections</h2>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {banner.characters.slice(0, 24).map((c) => (
            <CharacterCard
              key={c.id}
              character={c}
              href={`/marketplace/characters/${c.id}`}
            />
          ))}
        </div>
      </section>
    </div>
  );
}

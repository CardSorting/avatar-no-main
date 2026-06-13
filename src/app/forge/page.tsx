import { redirect } from "next/navigation";
import { currentUser } from "@/lib/firebase/session";
import { currentBanner } from "@/lib/gacha/rotation";
import { getUserCredits } from "@/lib/credits/ledger";
import { packCost } from "@/lib/gacha/pull";
import { CharacterCard } from "@/components/CharacterCard";
import { ForgePullPanel } from "@/components/ForgePullPanel";
import { ensureHydrated } from "@/lib/store";

/**
 * Forge page (authenticated). Replaces AvatarBackendWeb.ForgeLive (/forge).
 * Featured banner + open-pack flow. Guarded by the session cookie, mirroring
 * the LiveUser.require_auth on_mount hook.
 */
export const dynamic = "force-dynamic";

export default async function ForgePage() {
  await ensureHydrated();
  const user = await currentUser();
  if (!user) redirect("/login");

  const banner = currentBanner();
  const { creditsRemaining } = getUserCredits(user.uid);

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Forge</h1>
          <p className="mt-1 text-sm text-gray-400">{banner.pullSummary.statusLabel}</p>
        </div>
        <div className="text-right">
          <p className="text-xs text-gray-500">Credits</p>
          <p className="text-xl font-semibold text-gold">{creditsRemaining.toLocaleString()}</p>
        </div>
      </div>

      <ForgePullPanel
        canPull={banner.pullSummary.canPull}
        packCost={packCost()}
        initialCredits={creditsRemaining}
        oddsLabel={banner.pullSummary.oddsLabel}
      />

      <section className="mt-10">
        <h2 className="mb-4 text-lg font-semibold">Collections</h2>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {banner.characters.slice(0, 24).map((c) => (
            <CharacterCard key={c.id} character={c} />
          ))}
        </div>
      </section>
    </div>
  );
}

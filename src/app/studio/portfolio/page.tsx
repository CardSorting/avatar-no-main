import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Link from "@/components/Link";
import { brandTitle } from "@/lib/branding";
import { currentUser } from "@/lib/firebase/session";
import { ensureHydrated } from "@/lib/store";
import { listSharesByOwner, getCollectionForRead } from "@/lib/studio";
import { listCreatorCollections } from "@/lib/studio/store";
import { shareSellQuote } from "@/lib/studio/bonding-curve";
import * as marketStore from "@/lib/marketplace/store";
import { AvatarImage } from "@/components/AvatarImage";

export const metadata: Metadata = {
  title: brandTitle("Portfolio"),
};

export const dynamic = "force-dynamic";

export default async function StudioPortfolioPage() {
  await ensureHydrated();
  const user = await currentUser();
  if (!user) redirect("/login");

  const shares = listSharesByOwner(user.uid);
  const collections = listCreatorCollections({ creatorId: user.uid });

  const totals = collections.reduce(
    (acc, c) => ({
      earnings: acc.earnings + c.creatorEarningsCredits,
      marketCap: acc.marketCap + c.marketCapCredits,
      mints: acc.mints + c.sharesSold,
    }),
    { earnings: 0, marketCap: 0, mints: 0 },
  );

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <Link href="/studio" className="text-sm text-gray-400 hover:text-white">
        ← Back to Studio
      </Link>
      <h1 className="mt-4 text-2xl font-semibold">My portfolio</h1>

      {collections.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-4 text-lg font-semibold">Creator collections</h2>
          <div className="mb-4 grid grid-cols-3 gap-3 text-center text-sm">
            <div className="rounded-xl border border-edge bg-panel p-3">
              <p className="text-xs text-gray-500">Total earned</p>
              <p className="font-semibold text-neonSoft">{totals.earnings} cr</p>
            </div>
            <div className="rounded-xl border border-edge bg-panel p-3">
              <p className="text-xs text-gray-500">Market cap</p>
              <p className="font-semibold">{totals.marketCap} cr</p>
            </div>
            <div className="rounded-xl border border-edge bg-panel p-3">
              <p className="text-xs text-gray-500">Total mints</p>
              <p className="font-semibold">{totals.mints}</p>
            </div>
          </div>
          <ul className="space-y-3">
            {collections.map((c) => (
              <li key={c.id}>
                <Link
                  href={`/studio/collections/${c.id}`}
                  className="flex items-center gap-4 rounded-xl border border-edge bg-panel p-4 transition hover:border-neon/40"
                >
                  <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-lg">
                    <AvatarImage src={c.coverImageUrl} alt={c.title} sizes="56px" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{c.title}</p>
                    <p className="text-xs text-gray-500">
                      {c.sharesSold}/{c.sharesCap} mints · {c.creatorEarningsCredits} cr earned
                    </p>
                    <Link
                      href={`/studio/creators/${c.creatorId}`}
                      className="text-xs text-gray-500 hover:text-neonSoft"
                    >
                      Creator profile
                    </Link>
                  </div>
                  <span className="text-xs text-neonSoft">{c.status}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="mt-10">
        <h2 className="mb-4 text-lg font-semibold">My shares</h2>
        {shares.length === 0 ? (
          <p className="text-sm text-gray-500">No shares yet. Mint on a creator collection to get started.</p>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {shares.map((s) => {
              const collection = getCollectionForRead(s.collectionId);
              const sellPrice = shareSellQuote(s.mintPrice);
              const listed = marketStore.findActiveAuctionByCollectible(s.id);
              const canList =
                s.status === "collected" && !s.soldBack && s.variantImageUrl && !listed;
              return (
                <li key={s.id} className="rounded-xl border border-edge bg-panel overflow-hidden">
                  <div className="relative aspect-square">
                    <AvatarImage
                      src={s.variantImageUrl ?? collection?.coverImageUrl}
                      alt={`Share #${s.shareIndex}`}
                      sizes="33vw"
                    />
                  </div>
                  <div className="p-3">
                    <p className="truncate text-sm font-medium">{collection?.title ?? "Collection"}</p>
                    <p className="text-xs text-gray-500">
                      Minted for {s.mintPrice} cr · #{s.shareIndex}
                    </p>
                    {sellPrice != null && (
                      <p className="mt-1 text-xs text-gray-400">Curve sell quote: ~{sellPrice} cr</p>
                    )}
                    <div className="mt-2 flex flex-wrap gap-2">
                      <Link
                        href={`/studio/collections/${s.collectionId}`}
                        className="text-xs text-neonSoft hover:underline"
                      >
                        View collection
                      </Link>
                      {canList && (
                        <Link
                          href={`/marketplace/sell?item=${s.id}`}
                          className="text-xs text-gray-300 hover:underline"
                        >
                          List on marketplace
                        </Link>
                      )}
                      {listed && (
                        <span className="text-xs text-amber-400/90">Listed on marketplace</span>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}

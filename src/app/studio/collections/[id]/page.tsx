import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "@/components/Link";
import { brandTitle } from "@/lib/branding";
import { currentUser } from "@/lib/firebase/session";
import { getUserCredits } from "@/lib/credits";
import { ensureHydrated } from "@/lib/store";
import {
  getCollectionForRead,
  listSharesByCollection,
  listSharesByOwner,
} from "@/lib/studio";
import {
  mintPriceAt,
  totalRaiseIfSoldOut,
  curvePreview,
} from "@/lib/studio/bonding-curve";
import {
  holderLeaderboard,
  recipeSummary,
  customizationLabels,
} from "@/lib/studio/presenter";
import { listForCollection } from "@/lib/studio/mint-history";
import { recentMints } from "@/lib/studio/activity";
import { AvatarImage } from "@/components/AvatarImage";
import { MintPanel } from "@/components/studio/MintPanel";
import { HolderLeaderboard } from "@/components/studio/HolderLeaderboard";
import { StudioActivityFeed } from "@/components/studio/StudioActivityFeed";
import { CollectionLikeButton } from "@/components/studio/CollectionLikeButton";
import { userLikedCollection } from "@/lib/studio/likes";
import { studioWelfareSummary } from "@/lib/studio/welfare";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  await ensureHydrated();
  const c = getCollectionForRead(id);
  return {
    title: brandTitle(c?.title ?? "Collection"),
    openGraph: c
      ? {
          title: c.title,
          description: c.subtitle,
          images: [{ url: c.coverImageUrl }],
        }
      : undefined,
  };
}

export default async function StudioCollectionPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await ensureHydrated();
  const { id } = await params;
  const collection = getCollectionForRead(id);
  if (!collection) notFound();

  const user = await currentUser();
  const credits = user ? getUserCredits(user.uid).creditsRemaining : 0;
  const shares = listSharesByCollection(id);
  const holders = holderLeaderboard(shares, collection.sharesCap);
  const mintHistory = listForCollection(id, 20);
  const activity = recentMints(20).filter((m) => m.collectionId === id);
  const isCreator = user?.uid === collection.creatorId;
  const liked = user ? userLikedCollection(user.uid, id) : false;
  const welfare = user ? studioWelfareSummary(user.uid) : null;

  const userShares = user
    ? listSharesByOwner(user.uid)
        .filter((s) => s.collectionId === id && s.status === "collected")
        .map((s) => ({ id: s.id, mintPrice: s.mintPrice, shareIndex: s.shareIndex }))
    : [];

  const curvePoints = curvePreview(collection.sharesCap, 24).map((p) => ({
    share: p.share,
    mintPrice: p.mintPrice,
  }));

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <Link href="/studio" className="text-sm text-gray-400 hover:text-white">
        ← Back to Studio
      </Link>

      <div className="mt-6 grid gap-8 lg:grid-cols-2">
        <div>
          <div className="relative aspect-square overflow-hidden rounded-2xl border border-edge">
            <AvatarImage src={collection.coverImageUrl} alt={collection.title} sizes="50vw" />
            {collection.status === "graduated" && (
              <span className="absolute left-3 top-3 rounded-full bg-neon px-3 py-1 text-xs font-bold">
                GRADUATED
              </span>
            )}
          </div>

          {collection.mintedVariants.length > 1 && (
            <div className="mt-4">
              <p className="mb-2 text-sm text-gray-400">Minted variants</p>
              <div className="flex gap-2 overflow-x-auto pb-2">
                {collection.mintedVariants.map((url, i) => (
                  <div
                    key={`${url}-${i}`}
                    className="relative h-16 w-16 shrink-0 overflow-hidden rounded-lg border border-edge"
                  >
                    <AvatarImage src={url} alt={`Variant ${i + 1}`} sizes="64px" />
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="space-y-6">
          <div>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <h1 className="text-2xl font-semibold">{collection.title}</h1>
              <CollectionLikeButton
                collectionId={id}
                initialLikes={collection.likesCount}
                initialLiked={liked}
              />
            </div>
            <p className="mt-1 text-sm text-gray-400">{collection.subtitle}</p>
            <p className="mt-2 text-sm">
              by{" "}
              <Link href={`/studio/creators/${collection.creatorId}`} className="text-neonSoft hover:underline">
                {collection.creatorName}
              </Link>
              {isCreator && (
                <span className="ml-2 rounded-full bg-neon/20 px-2 py-0.5 text-xs text-neonSoft">
                  Your collection
                </span>
              )}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 text-center text-sm sm:grid-cols-4">
            {[
              { label: "Market cap", value: `${collection.marketCapCredits.toLocaleString()} cr` },
              { label: "Shares", value: `${collection.sharesSold}/${collection.sharesCap}` },
              { label: "Creator earned", value: `${collection.creatorEarningsCredits} cr` },
              { label: "Royalty", value: `${collection.creatorRoyaltyBps / 100}%` },
            ].map((stat) => (
              <div key={stat.label} className="rounded-xl border border-edge bg-panel p-3">
                <p className="text-xs text-gray-500">{stat.label}</p>
                <p className="text-sm font-semibold text-neonSoft">{stat.value}</p>
              </div>
            ))}
          </div>

          {user && !isCreator && welfare && (
            <p className="text-xs text-gray-500">
              Mint limit today: {welfare.remainingToday}/{welfare.dailyCap}
              {welfare.isNewUser ? " (new collector)" : ""}
            </p>
          )}

          {user && !isCreator && (
            <MintPanel
              collectionId={id}
              currentPrice={mintPriceAt(collection.sharesSold, collection.sharesCap)}
              sharesSold={collection.sharesSold}
              sharesCap={collection.sharesCap}
              initialCredits={credits}
              soldOut={collection.sharesSold >= collection.sharesCap}
              graduated={collection.status === "graduated"}
              creatorRoyaltyPercent={collection.creatorRoyaltyBps / 100}
              totalRaiseIfSoldOut={totalRaiseIfSoldOut(collection.sharesCap)}
              curvePoints={curvePoints}
              userShares={userShares}
              coverImageUrl={collection.coverImageUrl}
            />
          )}

          {!user && (
            <div className="rounded-2xl border border-edge bg-panel p-5 text-center">
              <p className="text-sm text-gray-400">Sign in to mint shares on this collection.</p>
              <Link href="/login" className="mt-3 inline-block rounded-xl bg-neon px-4 py-2 text-sm font-semibold text-white">
                Sign in
              </Link>
            </div>
          )}

          {isCreator && (
            <div className="rounded-2xl border border-neon/30 bg-neon/5 p-5">
              <p className="text-sm font-medium text-neonSoft">Creator dashboard</p>
              <p className="mt-2 text-xs text-gray-400">
                Earned {collection.creatorEarningsCredits} credits from {collection.sharesSold} mints.
                Share your link to grow market cap toward graduation.
              </p>
              <p className="mt-2 font-mono text-xs text-gray-500">
                /studio/collections/{id}
              </p>
            </div>
          )}

          <div>
            <h3 className="mb-2 text-sm font-semibold">Top holders</h3>
            <HolderLeaderboard holders={holders} />
          </div>

          <details className="rounded-xl border border-edge bg-panelMuted p-4">
            <summary className="cursor-pointer text-sm font-medium">Recipe & style</summary>
            <ul className="mt-3 space-y-1 text-xs text-gray-400">
              {recipeSummary(collection.recipe).map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
            <dl className="mt-3 grid grid-cols-2 gap-2 text-xs">
              {Object.entries(customizationLabels(collection.customization)).map(([k, v]) => (
                <div key={k}>
                  <dt className="text-gray-500 capitalize">{k}</dt>
                  <dd className="text-gray-300">{v}</dd>
                </div>
              ))}
            </dl>
          </details>
        </div>
      </div>

      {(activity.length > 0 || mintHistory.length > 0) && (
        <section className="mt-12">
          <h2 className="mb-4 text-lg font-semibold">Activity</h2>
          <StudioActivityFeed
            mints={
              activity.length > 0
                ? activity
                : mintHistory.map((h) => ({
                    id: String(h.shareId),
                    collectionId: id,
                    collectionTitle: collection.title,
                    coverImageUrl: collection.coverImageUrl,
                    minterName: String(h.minterName),
                    mintPrice: h.mintPrice as number,
                    mintPriceLabel: String(h.mintPriceLabel),
                    shareIndex: h.shareIndex as number,
                    variantImageUrl: null,
                    mintedAt: String(h.mintedAt),
                    timeAgoLabel: String(h.mintedAtLabel),
                  }))
            }
          />
        </section>
      )}
    </div>
  );
}

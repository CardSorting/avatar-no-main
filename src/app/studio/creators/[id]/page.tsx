import type { Metadata } from "next";
import Link from "@/components/Link";
import { notFound } from "next/navigation";
import { brandTitle } from "@/lib/branding";
import { ensureHydrated } from "@/lib/store";
import { listCreatorCollections } from "@/lib/studio/store";
import { collectionToMap } from "@/lib/studio/presenter";
import { AvatarImage } from "@/components/AvatarImage";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const collections = listCreatorCollections({ creatorId: id });
  const name = collections[0]?.creatorName ?? "Creator";
  return { title: brandTitle(name) };
}

export default async function CreatorProfilePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await ensureHydrated();
  const { id: creatorId } = await params;

  const collections = listCreatorCollections({ creatorId, sort: "marketCap" });
  if (collections.length === 0) notFound();

  const profile = {
    creatorName: collections[0]!.creatorName,
    creatorAvatar: collections[0]!.creatorAvatar,
    totalMarketCap: collections.reduce((sum, c) => sum + c.marketCapCredits, 0),
    totalEarnings: collections.reduce((sum, c) => sum + c.creatorEarningsCredits, 0),
    totalMints: collections.reduce((sum, c) => sum + c.sharesSold, 0),
  };

  const rows = collections.map(collectionToMap);

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <Link href="/studio" className="text-sm text-gray-400 hover:text-white">
        ← Back to Studio
      </Link>

      <header className="mt-6 flex items-center gap-4">
        <div className="relative h-16 w-16 overflow-hidden rounded-full border border-edge bg-panel">
          {profile.creatorAvatar ? (
            <AvatarImage src={profile.creatorAvatar} alt={profile.creatorName} sizes="64px" />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-xl font-semibold text-neonSoft">
              {profile.creatorName.slice(0, 1).toUpperCase()}
            </div>
          )}
        </div>
        <div>
          <h1 className="text-2xl font-semibold">{profile.creatorName}</h1>
          <p className="text-sm text-gray-500">
            Creator · {collections.length} collections ·{" "}
            <Link href={`/studio/discover?creatorId=${creatorId}`} className="text-neonSoft hover:underline">
              Public feed
            </Link>
          </p>
        </div>
      </header>

      <div className="mt-6 grid grid-cols-3 gap-3 text-center text-sm">
        <div className="rounded-xl border border-edge bg-panel p-3">
          <p className="text-xs text-gray-500">Market cap</p>
          <p className="font-semibold">{profile.totalMarketCap} cr</p>
        </div>
        <div className="rounded-xl border border-edge bg-panel p-3">
          <p className="text-xs text-gray-500">Total earned</p>
          <p className="font-semibold text-neonSoft">{profile.totalEarnings} cr</p>
        </div>
        <div className="rounded-xl border border-edge bg-panel p-3">
          <p className="text-xs text-gray-500">Total mints</p>
          <p className="font-semibold">{profile.totalMints}</p>
        </div>
      </div>

      <section className="mt-10">
        <h2 className="mb-4 text-lg font-semibold">Collections</h2>
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {rows.map((c) => (
            <li key={String(c.id)}>
              <Link
                href={`/studio/collections/${c.id}`}
                className="block overflow-hidden rounded-xl border border-edge bg-panel transition hover:border-neon/40"
              >
                <div className="relative aspect-square">
                  <AvatarImage src={String(c.coverImageUrl)} alt={String(c.title)} sizes="33vw" />
                </div>
                <div className="p-3">
                  <p className="truncate font-medium">{String(c.title)}</p>
                  <p className="text-xs text-gray-500">
                    {String(c.sharesSold)}/{String(c.sharesCap)} mints · {String(c.marketCapLabel)}
                  </p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

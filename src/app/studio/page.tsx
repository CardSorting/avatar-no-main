import type { Metadata } from "next";
import Link from "@/components/Link";
import { brandTitle } from "@/lib/branding";
import { currentUser } from "@/lib/auth/session";
import { ensureHydrated } from "@/lib/store";
import { browseCollections } from "@/lib/studio";
import { recentMints } from "@/lib/studio/activity";
import { CollectionCard } from "@/components/studio/CollectionCard";
import { StudioLiveActivity } from "@/components/studio/StudioLiveActivity";
import { LinkPendingIndicator } from "@/components/LinkPendingIndicator";

export const metadata: Metadata = {
  title: brandTitle("Studio"),
};

export const dynamic = "force-dynamic";

export default async function StudioPage({
  searchParams,
}: {
  searchParams: Promise<{ sort?: string }>;
}) {
  await ensureHydrated();
  const user = await currentUser();
  const { sort: sortParam } = await searchParams;
  const sort =
    sortParam === "hot" || sortParam === "marketCap" || sortParam === "ending"
      ? sortParam
      : "newest";

  const [collections, trending, activity] = await Promise.all([
    browseCollections({ limit: 24, sort }),
    browseCollections({ limit: 3, sort: "hot" }),
    Promise.resolve(recentMints(8)),
  ]);

  const sortLinks = [
    { id: "newest", label: "Newest" },
    { id: "hot", label: "Trending" },
    { id: "marketCap", label: "Market cap" },
    { id: "ending", label: "Ending soon" },
  ] as const;

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Creator Studio</h1>
          <p className="mt-1 max-w-xl text-sm text-gray-400">
            PUMP-style creator collections — constant-product bonding curves, credits only, 70% creator royalties.
          </p>
        </div>
        <div className="flex gap-2">
          {user && (
            <Link
              href="/studio/portfolio"
              className="rounded-xl border border-edge px-4 py-2.5 text-sm font-medium text-gray-300 hover:border-neon/40"
            >
              My portfolio
            </Link>
          )}
          {user ? (
            <Link
              href="/studio/create"
              className="rounded-xl bg-neon px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-neonSoft"
            >
              Create collection
            </Link>
          ) : (
            <Link
              href="/login"
              className="rounded-xl border border-neon px-5 py-2.5 text-sm font-semibold text-neonSoft transition hover:bg-neon/10"
            >
              Sign in to create
            </Link>
          )}
        </div>
      </div>

      {trending.length > 0 && (
        <section className="mt-10">
          <h2 className="mb-4 text-lg font-semibold">🔥 King of the hill</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            {trending.map((c, i) => (
              <div key={c.id} className="relative">
                {i === 0 && (
                  <span className="absolute -top-2 left-3 z-10 rounded-full bg-neon px-2 py-0.5 text-[10px] font-bold">
                    #1 TRENDING
                  </span>
                )}
                <CollectionCard collection={c} />
              </div>
            ))}
          </div>
        </section>
      )}

      <div className="mt-10 grid gap-8 lg:grid-cols-3">
        <section className="lg:col-span-2">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <h2 className="text-lg font-semibold">Discover</h2>
              <Link href="/studio/discover" className="text-xs text-neonSoft hover:underline">
                Public feed →
              </Link>
            </div>
            <div className="flex gap-1 rounded-lg border border-edge bg-panelMuted p-1">
              {sortLinks.map((s) => (
                <Link
                  key={s.id}
                  href={`/studio?sort=${s.id}`}
                  scroll={false}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-xs transition ${
                    sort === s.id ? "bg-neon text-white" : "text-gray-400 hover:text-white"
                  }`}
                >
                  {s.label}
                  <LinkPendingIndicator />
                </Link>
              ))}
            </div>
          </div>
          {collections.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-edge bg-panel p-12 text-center">
              <p className="text-gray-400">No creator collections yet.</p>
              {user && (
                <Link href="/studio/create" className="mt-4 inline-block text-sm text-neonSoft hover:underline">
                  Be the first creator →
                </Link>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
              {collections.map((c) => (
                <CollectionCard key={c.id} collection={c} />
              ))}
            </div>
          )}
        </section>

        <section>
          <h2 className="mb-4 text-lg font-semibold">Live mints</h2>
          <StudioLiveActivity initial={activity} />
        </section>
      </div>
    </div>
  );
}

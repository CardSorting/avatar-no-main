import type { Metadata } from "next";
import Link from "@/components/Link";
import { brandTitle } from "@/lib/branding";
import { currentUser } from "@/lib/firebase/session";
import { ensureHydrated } from "@/lib/store";
import { listDiscoveryAsync } from "@/lib/studio/discovery";
import { StudioDiscoverFeed } from "@/components/studio/StudioDiscoverFeed";

export const metadata: Metadata = {
  title: brandTitle("Discover"),
  description: "Public creator collections synced to Firestore discover feed.",
};

export const dynamic = "force-dynamic";

export default async function StudioDiscoverPage({
  searchParams,
}: {
  searchParams: Promise<{ creatorId?: string }>;
}) {
  await ensureHydrated();
  const user = await currentUser();
  const { creatorId } = await searchParams;

  const entries = await listDiscoveryAsync({ limit: 48, creatorId: creatorId ?? undefined });

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <Link href="/studio" className="text-sm text-gray-400 hover:text-white">
        ← Back to Studio
      </Link>

      <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Public discover</h1>
          <p className="mt-1 max-w-xl text-sm text-gray-400">
            Cross-app feed backed by Firestore <code className="text-gray-500">public_collections</code>.
            Studio collections sync here on publish and update live on mints.
          </p>
        </div>
        {user && (
          <Link
            href="/studio/create"
            className="rounded-xl bg-neon px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-neonSoft"
          >
            Create collection
          </Link>
        )}
      </div>

      {creatorId && (
        <p className="mt-4 text-sm text-gray-500">
          Filtered by creator ·{" "}
          <Link href="/studio/discover" className="text-neonSoft hover:underline">
            Show all
          </Link>
        </p>
      )}

      <section className="mt-8">
        <StudioDiscoverFeed initial={entries} creatorId={creatorId} />
      </section>
    </div>
  );
}

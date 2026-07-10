import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth/session";
import { listCollection } from "@/lib/marketplace";
import { getUserCredits } from "@/lib/credits";
import Link from "@/components/Link";
import { ensureHydrated } from "@/lib/store";
import { AvatarImage } from "@/components/AvatarImage";
import { isGeneratedAvatarUrl } from "@/lib/batches/client/preload-policy";
import { CreditBalanceBadge } from "@/components/CreditBalanceBadge";
import { BRAND, brandTitle } from "@/lib/branding";

export const metadata: Metadata = {
  title: brandTitle("My avatars"),
  description: `Your ${BRAND.name} collection — owned avatars, listings, and generation status.`,
};

/**
 * "My avatars" inventory page. Replaces ForgeLive :collection (/forge/collection).
 * Shows owned / listed / generating instances with sell + view actions.
 */
export const dynamic = "force-dynamic";

interface CollectionItem {
  collectibleId: string;
  displayName?: string | null;
  imageUrl?: string | null;
  referenceImageUrl?: string | null;
  listingStatus: string;
  listingStatusLabel: string;
  actionLabel: string;
  auctionId?: string;
  listingPath?: string;
}

export default async function MyAvatarsPage() {
  await ensureHydrated();
  const user = await currentUser();
  if (!user) redirect("/login");

  const items = listCollection(user.uid) as unknown as CollectionItem[];
  const credits = getUserCredits(user.uid);

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">My avatars</h1>
          <p className="mt-1 text-sm text-gray-400">{items.length} collected</p>
        </div>
        <div className="text-right">
          <p className="text-xs text-gray-500 mb-1">Your Wallet Balance</p>
          <CreditBalanceBadge credits={credits.creditsRemaining} walletKey={user.uid} size="md" />
        </div>
      </div>

      {items.length === 0 ? (
        <p className="mt-8 rounded-xl border border-dashed border-edge bg-panel/50 p-8 text-center text-sm text-gray-500">
          No avatars yet. Open packs in the <Link href="/forge" className="text-neonSoft hover:underline">Forge</Link>.
        </p>
      ) : (
        <div className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {items.map((item) => (
            <div key={item.collectibleId} className="overflow-hidden rounded-xl border border-edge bg-panel">
              <div className="relative aspect-square bg-panelMuted">
                <AvatarImage
                  key={item.imageUrl ?? item.collectibleId}
                  src={item.imageUrl}
                  fallbackSrc={isGeneratedAvatarUrl(item.imageUrl) ? null : item.referenceImageUrl}
                  allowFallback={!isGeneratedAvatarUrl(item.imageUrl)}
                  alt={item.displayName ?? ""}
                  sizes="(max-width: 640px) 50vw, 25vw"
                />
                <span className="absolute right-2 top-2 rounded bg-black/70 px-1.5 py-0.5 text-[10px] text-gray-200">
                  {item.listingStatusLabel}
                </span>
              </div>
              <div className="p-3">
                <p className="truncate text-sm font-medium text-white">{item.displayName}</p>
                {item.listingStatus === "owned" ? (
                  <Link
                    href={`/marketplace/sell?item=${item.collectibleId}`}
                    className="mt-2 inline-block rounded-md bg-neon px-3 py-1.5 text-xs font-medium text-white"
                  >
                    Sell
                  </Link>
                ) : item.listingPath ? (
                  <Link href={item.listingPath} className="mt-2 inline-block text-xs text-neonSoft hover:underline">
                    {item.actionLabel}
                  </Link>
                ) : (
                  <span className="mt-2 inline-block text-xs text-gray-500">{item.actionLabel}</span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth/session";
import { listCollection } from "@/lib/marketplace";
import { getUserCredits } from "@/lib/credits";
import { ensureHydrated } from "@/lib/store";
import { CreditBalanceBadge } from "@/components/CreditBalanceBadge";
import { MyAvatarsClient, type CollectionItem } from "@/components/MyAvatarsClient";
import { BRAND, brandTitle } from "@/lib/branding";

export const metadata: Metadata = {
  title: brandTitle("My avatars"),
  description: `Your ${BRAND.name} collection — owned avatars, listings, and generation status.`,
};

/**
 * "My avatars" inventory page. Replaces ForgeLive :collection (/forge/collection).
 * Shows owned / listed / generating instances with sell + view actions and TCG card frames.
 */
export const dynamic = "force-dynamic";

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
          <p className="mb-1 text-xs text-gray-500">Your Wallet Balance</p>
          <CreditBalanceBadge credits={credits.creditsRemaining} walletKey={user.uid} size="md" />
        </div>
      </div>

      <MyAvatarsClient items={items} />
    </div>
  );
}

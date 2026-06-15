import { redirect } from "next/navigation";
import { currentUser } from "@/lib/firebase/session";
import { listSellable } from "@/lib/marketplace";
import { SellForm } from "@/components/SellForm";
import { ensureHydrated } from "@/lib/store";

/**
 * Sell page. Replaces MarketplaceLive :sell (/marketplace/sell?item=).
 * Lists the user's sellable collectibles and a create-auction form.
 */
export const dynamic = "force-dynamic";

interface SellableItem {
  collectibleId: string;
  displayName?: string | null;
  imageUrl?: string | null;
  referenceImageUrl?: string | null;
}

export default async function SellPage({
  searchParams,
}: {
  searchParams: Promise<{ item?: string }>;
}) {
  await ensureHydrated();
  const user = await currentUser();
  if (!user) redirect("/login");

  const { item } = await searchParams;
  const sellable = listSellable(user.uid) as unknown as SellableItem[];

  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="text-2xl font-semibold">List an avatar</h1>
      <p className="mt-1 text-sm text-gray-400">
        Create an auction for a collected avatar. Bids escrow credits; settlement transfers ownership.
      </p>
      <SellForm sellable={sellable} preselect={item ?? null} />
    </div>
  );
}

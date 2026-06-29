import { redirect } from "next/navigation";
import Link from "@/components/Link";
import { currentUser } from "@/lib/firebase/session";
import {
  listSellerAuctions,
  listBidderAuctions,
  listBuyerPurchases,
  listSellerSales,
  listSavedAuctions,
} from "@/lib/marketplace";
import { ensureHydrated } from "@/lib/store";

/**
 * "My activity" page. Replaces MarketplaceLive :my (/marketplace/my).
 * Selling / winning / purchases / sales tabs (rendered as sections).
 */
export const dynamic = "force-dynamic";

interface Row {
  id: string;
  characterId: string;
  title?: string | null;
  characterName?: string | null;
  currentBid: number;
  status: string;
}

function Section({ title, rows, empty }: { title: string; rows: Row[]; empty: string }) {
  return (
    <section className="mt-8">
      <h2 className="mb-3 text-lg font-semibold">{title}</h2>
      {rows.length === 0 ? (
        <p className="rounded-lg border border-dashed border-edge bg-panel/50 p-4 text-sm text-gray-500">{empty}</p>
      ) : (
        <ul className="space-y-2">
          {rows.map((r) => (
            <li key={r.id} className="flex justify-between rounded-lg border border-edge bg-panel px-4 py-2 text-sm">
              <Link
                href={`/marketplace/characters/${r.characterId}/listings/${r.id}`}
                className="text-white hover:text-neonSoft"
              >
                {r.title ?? r.characterName}
              </Link>
              <span className="text-gold">{r.currentBid}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default async function MyActivityPage() {
  await ensureHydrated();
  const user = await currentUser();
  if (!user) redirect("/login");

  const selling = listSellerAuctions(user.uid) as unknown as Row[];
  const winning = listBidderAuctions(user.uid) as unknown as Row[];
  const purchases = listBuyerPurchases(user.uid) as unknown as Row[];
  const sales = listSellerSales(user.uid) as unknown as Row[];
  const saved = listSavedAuctions(user.uid) as unknown as Row[];

  return (
    <div className="mx-auto max-w-4xl px-4 py-10">
      <h1 className="text-2xl font-semibold">My marketplace activity</h1>
      <Section title="Saved" rows={saved} empty="No saved listings yet." />
      <Section title="Selling" rows={selling} empty="No active listings." />
      <Section title="Winning" rows={winning} empty="You are not the top bidder on any auction." />
      <Section title="Purchases" rows={purchases} empty="No won auctions yet." />
      <Section title="Sales" rows={sales} empty="No completed sales yet." />
    </div>
  );
}

import Link from "next/link";
import Image from "next/image";
import { notFound } from "next/navigation";
import { getCharacterMarketplace } from "@/lib/marketplace";
import { ensureHydrated } from "@/lib/store";

/**
 * Character hub page. Replaces MarketplaceLive :character (/marketplace/characters/:id).
 * Lists the character's active auctions.
 */
export const dynamic = "force-dynamic";

interface AuctionMap {
  id: string;
  title?: string | null;
  imageUrl?: string | null;
  currentBid: number;
  minimumBid: number;
  bidCount: number;
  endsAt: string;
}

export default async function CharacterHubPage({
  params,
}: {
  params: Promise<{ characterId: string }>;
}) {
  await ensureHydrated();
  const { characterId } = await params;
  const result = getCharacterMarketplace(characterId);
  if (!result.ok) notFound();

  const data = result.value as {
    character: { id: string; name: string; category: string; portraitUrl: string | null };
    auctions: AuctionMap[];
  };
  const { character, auctions } = data;

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <Link href="/marketplace" className="text-sm text-neonSoft hover:underline">
        ← Marketplace
      </Link>
      <div className="mt-4 flex items-center gap-4">
        {character.portraitUrl && (
          <div className="relative h-20 w-20 overflow-hidden rounded-xl bg-panelMuted">
            <Image src={character.portraitUrl} alt={character.name} fill unoptimized className="object-cover" />
          </div>
        )}
        <div>
          <h1 className="text-2xl font-semibold">{character.name}</h1>
          <p className="text-sm text-gray-500">{character.category}</p>
        </div>
      </div>

      <h2 className="mb-4 mt-8 text-lg font-semibold">Active listings</h2>
      {auctions.length === 0 ? (
        <p className="rounded-xl border border-dashed border-edge bg-panel/50 p-6 text-center text-sm text-gray-500">
          No active auctions for this character yet.
        </p>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {auctions.map((a) => (
            <Link
              key={a.id}
              href={`/marketplace/characters/${character.id}/listings/${a.id}`}
              className="group overflow-hidden rounded-xl border border-edge bg-panel transition hover:border-neon"
            >
              <div className="relative aspect-square bg-panelMuted">
                {a.imageUrl && (
                  <Image src={a.imageUrl} alt={a.title ?? ""} fill unoptimized className="object-cover" />
                )}
              </div>
              <div className="p-3">
                <p className="truncate text-sm font-medium text-white">{a.title}</p>
                <p className="mt-1 text-xs text-gray-500">
                  {a.bidCount > 0 ? `Current ${a.currentBid}` : `Start ${a.minimumBid}`} · {a.bidCount} bids
                </p>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

import Link from "@/components/Link";
import Image from "next/image";
import { notFound } from "next/navigation";
import { getListing } from "@/lib/marketplace";
import { currentUser } from "@/lib/firebase/session";
import { BidPanel } from "@/components/BidPanel";
import { SaveListingButton } from "@/components/SaveListingButton";
import { ensureHydrated } from "@/lib/store";

/**
 * Listing detail page. Replaces MarketplaceLive :listing
 * (/marketplace/characters/:id/listings/:auctionId). Shows the auction and a
 * bid form (sign-in required to bid).
 */
export const dynamic = "force-dynamic";

interface ListingMap {
  id: string;
  title?: string | null;
  description?: string | null;
  imageUrl?: string | null;
  status: string;
  currentBid: number;
  minimumBid: number;
  bidCount: number;
  endsAt: string;
  sellerUid: string;
  active: boolean;
}

export default async function ListingPage({
  params,
}: {
  params: Promise<{ characterId: string; auctionId: string }>;
}) {
  await ensureHydrated();
  const { characterId, auctionId } = await params;
  const user = await currentUser();
  const result = getListing(characterId, auctionId, user?.uid ?? null);
  if (!result.ok) notFound();

  const data = result.value as {
    listing: ListingMap;
    character: { id: string; name: string };
    saved: boolean;
  };
  const { listing, character, saved } = data;
  const isSeller = user?.uid === listing.sellerUid;

  return (
    <div className="mx-auto max-w-4xl px-4 py-10">
      <Link href={`/marketplace/characters/${character.id}`} className="text-sm text-neonSoft hover:underline">
        ← {character.name}
      </Link>

      <div className="mt-4 grid gap-8 sm:grid-cols-2">
        <div className="relative aspect-square overflow-hidden rounded-2xl border border-edge bg-panelMuted">
          {listing.imageUrl && (
            <Image src={listing.imageUrl} alt={listing.title ?? ""} fill unoptimized className="object-cover" />
          )}
        </div>

        <div>
          <h1 className="text-2xl font-semibold">{listing.title}</h1>
          {listing.description && <p className="mt-2 text-sm text-gray-400">{listing.description}</p>}

          <dl className="mt-6 space-y-3 rounded-xl border border-edge bg-panel p-4 text-sm">
            <div className="flex justify-between">
              <dt className="text-gray-500">Status</dt>
              <dd className="text-white">{listing.status}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-gray-500">{listing.bidCount > 0 ? "Current bid" : "Start price"}</dt>
              <dd className="text-gold">{listing.currentBid > 0 ? listing.currentBid : listing.minimumBid}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-gray-500">Bids</dt>
              <dd className="text-white">{listing.bidCount}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-gray-500">Ends</dt>
              <dd className="text-white">{new Date(listing.endsAt).toLocaleString()}</dd>
            </div>
          </dl>

          {listing.active && !isSeller && (
            <BidPanel
              characterId={character.id}
              auctionId={listing.id}
              minimumBid={listing.minimumBid}
              signedIn={Boolean(user)}
            />
          )}
          {isSeller && (
            <p className="mt-4 text-xs text-gray-500">This is your listing — you cannot bid on it.</p>
          )}

          {user && !isSeller && listing.active && (
            <div className="mt-4">
              <SaveListingButton characterId={character.id} auctionId={listing.id} initialSaved={saved} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

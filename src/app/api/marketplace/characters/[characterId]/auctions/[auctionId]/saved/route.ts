import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/api/auth";
import { toggleSavedListing } from "@/lib/marketplace";
import { ensureHydrated, flushStores } from "@/lib/store";

/**
 * POST /api/marketplace/characters/:characterId/auctions/:auctionId/saved
 * Port of MarketplaceController.toggle_saved/2 (authenticated).
 * Bookmarks or un-bookmarks a listing for the current user.
 */
export const dynamic = "force-dynamic";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ characterId: string; auctionId: string }> },
) {
  const auth = await requireApiUser(req);
  if (!auth.ok) return auth.response;
  const { characterId, auctionId } = await params;
  await ensureHydrated();
  const result = toggleSavedListing(auth.user.uid, characterId, auctionId);
  await flushStores();
  return NextResponse.json(result);
}

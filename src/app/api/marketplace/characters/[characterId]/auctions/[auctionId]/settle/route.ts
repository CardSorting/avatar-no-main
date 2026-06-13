import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/api/auth";
import { settleAuction } from "@/lib/marketplace";
import { ensureHydrated, flushStores } from "@/lib/store";

/**
 * POST /api/marketplace/characters/:characterId/auctions/:auctionId/settle
 * Port of MarketplaceController.settle_auction/2 (authenticated, manual settle).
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
  const result = settleAuction(characterId, auctionId);
  await flushStores();
  if (!result.ok) {
    const status = result.error === "not_found" ? 404 : 409;
    return NextResponse.json({ error: result.error }, { status });
  }
  return NextResponse.json(result.value);
}

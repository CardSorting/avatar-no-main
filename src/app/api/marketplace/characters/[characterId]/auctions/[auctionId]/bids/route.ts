import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/api/auth";
import { placeBid } from "@/lib/marketplace";
import { ensureHydrated, flushStores } from "@/lib/store";
import { getUserCredits } from "@/lib/credits";

/**
 * POST /api/marketplace/characters/:characterId/auctions/:auctionId/bids
 * Port of MarketplaceController.place_bid/2 (authenticated). Escrows credits.
 */
export const dynamic = "force-dynamic";

const STATUS: Record<string, number> = {
  not_found: 404,
  auction_not_active: 409,
  cannot_bid_on_own_auction: 403,
  bid_too_low: 422,
  insufficient_credits: 402,
};

export async function POST(
  req: Request,
  { params }: { params: Promise<{ characterId: string; auctionId: string }> },
) {
  const auth = await requireApiUser(req);
  if (!auth.ok) return auth.response;

  const { characterId, auctionId } = await params;
  let body: { amount?: unknown };
  try {
    body = (await req.json()) as { amount?: unknown };
  } catch {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  }
  const amount = Number(body.amount);
  if (!Number.isInteger(amount)) return NextResponse.json({ error: "invalid_amount" }, { status: 400 });

  await ensureHydrated();
  const result = placeBid(auth.user.uid, characterId, auctionId, amount);
  await flushStores();
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: STATUS[result.error] ?? 400 });
  return NextResponse.json({
    ...result.value,
    creditsRemaining: getUserCredits(auth.user.uid).creditsRemaining,
  });
}

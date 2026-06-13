import { NextResponse } from "next/server";
import { characterPriceHistory } from "@/lib/marketplace";
import { ensureHydrated } from "@/lib/store";

/**
 * GET /api/marketplace/characters/:characterId/price-history?limit=30
 * Port of MarketplaceController.price_history/2 (public).
 * Per-character settled-sale snapshots, newest first.
 */
export const dynamic = "force-dynamic";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ characterId: string }> },
) {
  const { characterId } = await params;
  const url = new URL(req.url);
  const limit = Math.min(Math.max(Number(url.searchParams.get("limit")) || 30, 1), 100);
  await ensureHydrated();
  return NextResponse.json({ history: characterPriceHistory(characterId, limit) });
}

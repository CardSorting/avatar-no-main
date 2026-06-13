import { NextResponse } from "next/server";
import { getCharacterMarketplace } from "@/lib/marketplace";
import { ensureHydrated } from "@/lib/store";

/**
 * GET /api/marketplace/characters/:characterId
 * Port of MarketplaceController.show_character/2 (public).
 */
export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ characterId: string }> },
) {
  await ensureHydrated();
  const { characterId } = await params;
  const result = getCharacterMarketplace(characterId);
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.error === "character_not_found" ? 404 : 400 });
  }
  return NextResponse.json(result.value);
}

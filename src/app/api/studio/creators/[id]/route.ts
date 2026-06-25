import { NextResponse } from "next/server";
import { ensureHydrated } from "@/lib/store";
import { listCreatorCollections } from "@/lib/studio/store";
import { collectionToMap } from "@/lib/studio/presenter";
import { listDiscoveryAsync } from "@/lib/studio/discovery";

export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  await ensureHydrated();
  const { id: creatorId } = await params;

  const collections = listCreatorCollections({ creatorId, sort: "marketCap" });
  if (collections.length === 0) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  const profile = {
    creatorId,
    creatorName: collections[0]!.creatorName,
    creatorAvatar: collections[0]!.creatorAvatar,
    collectionCount: collections.length,
    totalMarketCap: collections.reduce((sum, c) => sum + c.marketCapCredits, 0),
    totalEarnings: collections.reduce((sum, c) => sum + c.creatorEarningsCredits, 0),
    totalMints: collections.reduce((sum, c) => sum + c.sharesSold, 0),
  };

  return NextResponse.json({
    profile,
    collections: collections.map(collectionToMap),
    discovery: await listDiscoveryAsync({ creatorId, limit: 24 }),
  });
}

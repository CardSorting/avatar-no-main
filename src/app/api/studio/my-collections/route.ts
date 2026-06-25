import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/api/auth";
import { ensureHydrated } from "@/lib/store";
import { listCreatorCollections } from "@/lib/studio";
import { collectionToMap } from "@/lib/studio/presenter";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const auth = await requireApiUser(req);
  if (!auth.ok) return auth.response;

  await ensureHydrated();
  const raw = listCreatorCollections({ creatorId: auth.user.uid });
  const collections = raw.map(collectionToMap);

  const totals = {
    marketCap: raw.reduce((s, c) => s + c.marketCapCredits, 0),
    earnings: raw.reduce((s, c) => s + c.creatorEarningsCredits, 0),
    sharesSold: raw.reduce((s, c) => s + c.sharesSold, 0),
  };

  return NextResponse.json({ collections, totals });
}

import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/api/auth";
import { ensureHydrated } from "@/lib/store";
import { listSharesByOwner, getCollectionForRead } from "@/lib/studio";
import { shareToMap } from "@/lib/studio/presenter";
import { shareSellQuote } from "@/lib/studio/bonding-curve";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const auth = await requireApiUser(req);
  if (!auth.ok) return auth.response;

  await ensureHydrated();
  const shares = listSharesByOwner(auth.user.uid).map((s) => {
    const collection = getCollectionForRead(s.collectionId);
    return {
      ...shareToMap(s, collection),
      sellQuote: shareSellQuote(s.mintPrice),
      collectionStatus: collection?.status ?? null,
    };
  });

  return NextResponse.json({ shares });
}

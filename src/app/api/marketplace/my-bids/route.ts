import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/api/auth";
import { listBidderAuctions } from "@/lib/marketplace";
import { ensureHydrated } from "@/lib/store";

/** GET /api/marketplace/my-bids — active auctions the user is winning. */
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  await ensureHydrated();
  const auth = await requireApiUser(req);
  if (!auth.ok) return auth.response;
  return NextResponse.json({ auctions: listBidderAuctions(auth.user.uid) });
}

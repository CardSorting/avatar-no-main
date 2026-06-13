import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/api/auth";
import { listSellerAuctions } from "@/lib/marketplace";
import { ensureHydrated } from "@/lib/store";

/** GET /api/marketplace/my-auctions — active listings the user is selling. */
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  await ensureHydrated();
  const auth = await requireApiUser(req);
  if (!auth.ok) return auth.response;
  return NextResponse.json({ auctions: listSellerAuctions(auth.user.uid) });
}

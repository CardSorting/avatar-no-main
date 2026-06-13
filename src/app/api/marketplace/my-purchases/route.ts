import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/api/auth";
import { listBuyerPurchases } from "@/lib/marketplace";
import { ensureHydrated } from "@/lib/store";

/** GET /api/marketplace/my-purchases — auctions the user won. */
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  await ensureHydrated();
  const auth = await requireApiUser(req);
  if (!auth.ok) return auth.response;
  return NextResponse.json({ purchases: listBuyerPurchases(auth.user.uid) });
}

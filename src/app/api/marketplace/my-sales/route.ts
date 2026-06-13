import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/api/auth";
import { listSellerSales } from "@/lib/marketplace";
import { ensureHydrated } from "@/lib/store";

/** GET /api/marketplace/my-sales — auctions the user sold. */
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  await ensureHydrated();
  const auth = await requireApiUser(req);
  if (!auth.ok) return auth.response;
  return NextResponse.json({ sales: listSellerSales(auth.user.uid) });
}

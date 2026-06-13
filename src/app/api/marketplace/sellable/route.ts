import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/api/auth";
import { listSellable } from "@/lib/marketplace";
import { ensureHydrated } from "@/lib/store";

/**
 * GET /api/marketplace/sellable
 * Collected avatars the user can list (Marketplace.list_sellable_collectibles/1).
 */
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  await ensureHydrated();
  const auth = await requireApiUser(req);
  if (!auth.ok) return auth.response;
  return NextResponse.json({ sellable: listSellable(auth.user.uid) });
}

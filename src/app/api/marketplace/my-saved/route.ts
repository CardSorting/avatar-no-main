import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/api/auth";
import { listSavedAuctions } from "@/lib/marketplace";
import { ensureHydrated } from "@/lib/store";

/**
 * GET /api/marketplace/my-saved
 * Port of MarketplaceController.my_saved/2 (authenticated).
 * Active listings the user bookmarked, ending-soon first.
 */
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const auth = await requireApiUser(req);
  if (!auth.ok) return auth.response;
  await ensureHydrated();
  return NextResponse.json({ saved: listSavedAuctions(auth.user.uid) });
}

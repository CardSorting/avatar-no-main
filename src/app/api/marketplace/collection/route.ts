import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/api/auth";
import { listCollection } from "@/lib/marketplace";
import { ensureHydrated } from "@/lib/store";

/**
 * GET /api/marketplace/collection
 * Full inventory ("My avatars") for the user (Marketplace.list_collection/1).
 */
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  await ensureHydrated();
  const auth = await requireApiUser(req);
  if (!auth.ok) return auth.response;
  const items = listCollection(auth.user.uid);
  const listed = items.filter((i) => i.listingStatus === "listed").length;
  const generating = items.filter((i) => i.listingStatus === "generating").length;
  return NextResponse.json({
    items,
    summary: { total: items.length, listed, generating, owned: items.length - listed - generating },
  });
}

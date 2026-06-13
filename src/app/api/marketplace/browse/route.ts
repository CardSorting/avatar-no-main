import { NextResponse } from "next/server";
import { browseHubs } from "@/lib/marketplace";
import { ensureHydrated } from "@/lib/store";

/**
 * GET /api/marketplace/browse?category=
 * Port of AvatarBackendWeb.MarketplaceController.browse/2 (public).
 * STATUS: stub data source (see src/lib/marketplace/index.ts).
 */
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  await ensureHydrated();
  const category = new URL(req.url).searchParams.get("category") ?? undefined;
  return NextResponse.json({ hubs: browseHubs(category), note: "marketplace port in progress" });
}

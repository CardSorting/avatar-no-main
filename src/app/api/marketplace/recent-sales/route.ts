import { NextResponse } from "next/server";
import { recentSales } from "@/lib/marketplace";
import { ensureHydrated } from "@/lib/store";

/**
 * GET /api/marketplace/recent-sales
 * Port of AvatarBackendWeb.MarketplaceController.recent_sales/2 (public).
 * STATUS: stub data source (see src/lib/marketplace/index.ts).
 */
export const dynamic = "force-dynamic";

export async function GET() {
  await ensureHydrated();
  return NextResponse.json({ sales: recentSales(), note: "marketplace port in progress" });
}

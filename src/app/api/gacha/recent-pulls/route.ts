import { NextResponse } from "next/server";
import { recentPulls, liveStats } from "@/lib/gacha/activity";

/**
 * GET /api/gacha/recent-pulls
 * Port of AvatarBackendWeb.GachaController.recent_pulls/2.
 * Community pull feed + live stats.
 */
export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({
    pulls: recentPulls(12),
    stats: liveStats(),
  });
}

import { NextResponse } from "next/server";
import { ensureHydrated } from "@/lib/store";
import { recentMints, studioMintsToday } from "@/lib/studio/activity";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  await ensureHydrated();
  const url = new URL(req.url);
  const limit = Math.min(Number(url.searchParams.get("limit") ?? 12), 50);

  return NextResponse.json({
    mints: recentMints(limit),
    mintsToday: studioMintsToday(),
  });
}

import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/api/auth";
import { welfareSummary } from "@/lib/gacha/welfare";
import { ensureHydrated } from "@/lib/store";

/**
 * GET /api/gacha/welfare
 * Per-user pity / spark / SR-floor summary for the forge UI.
 * Port of the Pity/Spark/SrFloor.summary surfaces exposed by the LiveView.
 */
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const auth = await requireApiUser(req);
  if (!auth.ok) return auth.response;
  await ensureHydrated();
  return NextResponse.json(welfareSummary(auth.user.uid));
}

import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/api/auth";
import { claimDrip } from "@/lib/credits";
import { ensureHydrated, flushStores } from "@/lib/store";

/**
 * POST /api/credits/drip
 * Authenticated endpoint to claim the credit drip.
 * Backed by the cryptographic double-entry ledger.
 */
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  await ensureHydrated();
  const auth = await requireApiUser(req);
  if (!auth.ok) return auth.response;

  const result = claimDrip(auth.user.uid);
  
  if (!result.ok) {
    const status = result.error === "tank_full" || result.error === "drip_on_cooldown" ? 400 : 500;
    return NextResponse.json({ error: result.error }, { status });
  }

  await flushStores();
  return NextResponse.json({
    ok: true,
    creditsAdded: result.value.creditsAdded,
    creditsRemaining: result.value.creditsRemaining,
  });
}

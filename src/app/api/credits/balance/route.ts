import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/api/auth";
import { getUserCredits } from "@/lib/credits";
import { ensureHydrated } from "@/lib/store";

/**
 * GET /api/credits/balance
 * Authenticated credit balance + limit + tier (Credits.get_user_credits/2),
 * now backed by the cryptographic double-entry ledger.
 */
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  await ensureHydrated();
  const auth = await requireApiUser(req);
  if (!auth.ok) return auth.response;
  return NextResponse.json(getUserCredits(auth.user.uid), {
    headers: { "Cache-Control": "private, no-store" },
  });
}

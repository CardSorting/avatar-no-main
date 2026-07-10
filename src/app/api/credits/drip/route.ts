import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/api/auth";
import { claimDrip, getUserCredits } from "@/lib/credits";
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

  const rawIdempotencyKey = req.headers.get("idempotency-key")?.trim() ?? "";
  if (rawIdempotencyKey.length > 100 || (rawIdempotencyKey && !/^[A-Za-z0-9._:-]+$/.test(rawIdempotencyKey))) {
    return NextResponse.json({ error: "invalid_idempotency_key" }, { status: 400 });
  }

  const result = claimDrip(auth.user.uid, rawIdempotencyKey || undefined);
  
  if (!result.ok) {
    const wallet = getUserCredits(auth.user.uid);
    const retryAfter = result.error === "drip_on_cooldown"
      ? Math.max(1, Math.ceil((wallet.nextDripTime - wallet.serverTime) / 1000))
      : null;
    return NextResponse.json(
      { error: result.error, wallet },
      {
        status: result.error === "tank_full" || result.error === "drip_on_cooldown" ? 409 : 500,
        headers: {
          "Cache-Control": "private, no-store",
          ...(retryAfter ? { "Retry-After": String(retryAfter) } : {}),
        },
      },
    );
  }

  try {
    await flushStores();
  } catch (error) {
    console.error("[wallet] drip persistence failed", error);
    return NextResponse.json(
      { error: "wallet_temporarily_unavailable", wallet: getUserCredits(auth.user.uid) },
      { status: 503, headers: { "Cache-Control": "private, no-store", "Retry-After": "2" } },
    );
  }

  const wallet = getUserCredits(auth.user.uid);
  return NextResponse.json({
    ok: true,
    creditsAdded: result.value.creditsAdded,
    creditsRemaining: result.value.creditsRemaining,
    claimId: result.value.claimId,
    claimedAt: result.value.claimedAt,
    nextDripTime: result.value.nextDripTime,
    duplicate: result.value.duplicate,
    wallet,
  }, { headers: { "Cache-Control": "private, no-store" } });
}

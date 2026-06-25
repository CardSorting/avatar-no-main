import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/api/auth";
import { studioRateLimit } from "@/lib/api/rate-limit";
import { ensureHydrated, flushStores } from "@/lib/store";
import { mintCollectionShare, getUserCredits } from "@/lib/studio";
import { shareToMap, collectionToMap } from "@/lib/studio/presenter";

const MINT_ERRORS: Record<string, number> = {
  insufficient_credits: 402,
  collection_not_found: 404,
  sold_out: 409,
  creator_cannot_mint: 403,
  mint_daily_cap: 429,
  mint_new_user_cap: 429,
  concurrent_mint: 409,
};

export const dynamic = "force-dynamic";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireApiUser(req);
  if (!auth.ok) return auth.response;

  const rl = studioRateLimit(auth.user.uid, "mint");
  if (!rl.ok) {
    return NextResponse.json(
      { error: rl.error, retryAfterMs: rl.retryAfterMs },
      { status: 429, headers: { "Retry-After": String(Math.ceil(rl.retryAfterMs / 1000)) } },
    );
  }

  await ensureHydrated();
  const { id } = await params;

  const requestId =
    req.headers.get("idempotency-key") ||
    `mint_${Date.now()}_${Math.random().toString(36).slice(2)}`;

  const result = await mintCollectionShare(
    auth.user.uid,
    id,
    requestId,
    { name: auth.user.name ?? "Collector" },
  );

  if (!result.ok) {
    await flushStores();
    return NextResponse.json(
      { error: result.error },
      { status: MINT_ERRORS[result.error] ?? 422 },
    );
  }

  await flushStores();
  const status = result.value.duplicate ? 200 : 201;
  return NextResponse.json(
    {
      share: shareToMap(result.value.share, result.value.collection),
      collection: collectionToMap(result.value.collection),
      batch: result.value.batch,
      creditsRemaining: getUserCredits(auth.user.uid).creditsRemaining,
      duplicate: result.value.duplicate ?? false,
    },
    { status },
  );
}

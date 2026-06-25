import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/api/auth";
import { studioRateLimit } from "@/lib/api/rate-limit";
import { ensureHydrated, flushStores } from "@/lib/store";
import { sellCollectionShare, getUserCredits } from "@/lib/studio";
import { shareToMap, collectionToMap } from "@/lib/studio/presenter";

export const dynamic = "force-dynamic";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireApiUser(req);
  if (!auth.ok) return auth.response;

  const rl = studioRateLimit(auth.user.uid, "sell");
  if (!rl.ok) {
    return NextResponse.json(
      { error: rl.error, retryAfterMs: rl.retryAfterMs },
      { status: 429, headers: { "Retry-After": String(Math.ceil(rl.retryAfterMs / 1000)) } },
    );
  }

  await ensureHydrated();

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  const shareId = body.shareId;
  if (typeof shareId !== "string") {
    return NextResponse.json({ error: "share_id_required" }, { status: 400 });
  }

  const requestId =
    req.headers.get("idempotency-key") ||
    `sell_${Date.now()}_${Math.random().toString(36).slice(2)}`;

  const result = await sellCollectionShare(auth.user.uid, shareId, requestId);

  if (!result.ok) {
    await flushStores();
    const status =
      result.error === "share_not_found"
        ? 404
        : result.error === "already_sold_back"
          ? 409
          : result.error === "share_listed_on_marketplace"
            ? 409
            : result.error === "concurrent_sell"
              ? 409
              : 422;
    return NextResponse.json({ error: result.error }, { status });
  }

  await flushStores();
  return NextResponse.json({
    share: shareToMap(result.value.share, result.value.collection),
    collection: collectionToMap(result.value.collection),
    creditsReturned: result.value.creditsReturned,
    creditsRemaining: getUserCredits(auth.user.uid).creditsRemaining,
  });
}

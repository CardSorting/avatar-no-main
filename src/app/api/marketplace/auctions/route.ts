import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/api/auth";
import { createAuction } from "@/lib/marketplace";
import { ensureHydrated, flushStores } from "@/lib/store";

/**
 * POST /api/marketplace/auctions
 * Port of MarketplaceController.create_auction/2 (authenticated).
 * Body: { collectibleId, startPrice, durationSeconds?, title?, description? }
 */
export const dynamic = "force-dynamic";

const STATUS: Record<string, number> = {
  missing_collectible_id: 400,
  collectible_not_found: 404,
  not_owner: 403,
  collectible_not_collected: 409,
  missing_avatar_image: 409,
  already_listed: 409,
  invalid_start_price: 422,
  character_not_found: 404,
};

export async function POST(req: Request) {
  const auth = await requireApiUser(req);
  if (!auth.ok) return auth.response;

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  }

  await ensureHydrated();
  const result = createAuction(auth.user.uid, {
    collectibleId: body.collectibleId as string | undefined,
    startPrice: Number(body.startPrice),
    durationSeconds: body.durationSeconds ? Number(body.durationSeconds) : undefined,
    title: body.title as string | undefined,
    description: body.description as string | undefined,
  });
  await flushStores();
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: STATUS[result.error] ?? 400 });
  return NextResponse.json(result.value, { status: 201 });
}

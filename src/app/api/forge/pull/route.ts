import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/api/auth";
import { createPull } from "@/lib/gacha/pull";
import { ensureBatchesRecovered, flushStores } from "@/lib/store";

/**
 * POST /api/forge/pull
 * Opens one forge pack for the authenticated user.
 * Port of the LiveView "open pack" event -> AvatarBackend.Gacha.create_pull/1.
 */
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const auth = await requireApiUser(req);
  if (!auth.ok) return auth.response;

  await ensureBatchesRecovered();
  const result = createPull(auth.user.uid);
  if (!result.ok) {
    await flushStores();
    const status =
      result.error === "insufficient_credits"
        ? 402
        : result.error === "sold_out" || result.error === "rotation_exhausted"
          ? 409
          : result.error === "missing_character_image"
            ? 422
            : 503;
    return NextResponse.json({ error: result.error }, { status });
  }

  // Durably persist the credit spend + claimed instance before acknowledging.
  await flushStores();

  return NextResponse.json({
    pull: result.pull,
    batch: { id: result.batch.id, status: result.batch.status },
    creditsRemaining: result.creditsRemaining,
    openingPath: `/forge/packs/${result.pull.collectibleId}`,
  });
}

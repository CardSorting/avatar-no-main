import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/api/auth";
import { getUserCredits, spendCredits, refundCredits } from "@/lib/credits";
import { creditCost } from "@/lib/batches/orchestration";
import { executeSyncAvatarGeneration } from "@/lib/generation/avatar-generation-gateway";
import { storeAvatarImage } from "@/lib/generation/image-storage";
import { ensureHydrated, flushStores } from "@/lib/store";

/**
 * POST /api/avatar
 * Port of AvatarBackendWeb.AvatarController.create/2 + Avatar.generate/5.
 *
 * Single synchronous avatar generation: reserve credits -> gateway validate +
 * generate -> ImageStorage persist -> return image URL. Refunds on upstream/storage
 * failure. Honours an optional Idempotency-Key via the request id.
 *
 * Body: { action?: "generate"|"edit", prompt?, instruction?, base64Image?,
 *         referenceImage?, generationMode?, model? }
 */
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const auth = await requireApiUser(req);
  if (!auth.ok) return auth.response;
  const uid = auth.user.uid;

  let payload: Record<string, unknown>;
  try {
    payload = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Request body must be valid JSON" }, { status: 400 });
  }

  const action = payload.action === "edit" ? "edit" : "generate";
  const model = payload.model as string | undefined;
  const requestId =
    req.headers.get("idempotency-key") ||
    `req_${Date.now()}_${Math.random().toString(36).slice(2)}`;

  if (action === "generate" && (typeof payload.prompt !== "string" || payload.prompt.trim() === "")) {
    return NextResponse.json({ error: "Prompt is required" }, { status: 400 });
  }
  if (
    action === "edit" &&
    (typeof payload.instruction !== "string" || typeof payload.base64Image !== "string")
  ) {
    return NextResponse.json({ error: "base64Image and instruction are required" }, { status: 400 });
  }

  const cost = creditCost(action, model);

  await ensureHydrated();
  const reservation = spendCredits(uid, cost, { model, requestId, action });
  if (!reservation.ok) {
    await flushStores();
    const status = reservation.error === "insufficient_credits" ? 402 : 400;
    return NextResponse.json({ error: reservation.error }, { status });
  }

  const gen = await executeSyncAvatarGeneration(
    action === "generate"
      ? {
          action: "generate",
          prompt: payload.prompt as string,
          model,
          referenceImage: (payload.referenceImage as string) ?? null,
          generationMode:
            payload.generationMode === "text_to_image" || payload.generationMode === "image_to_image"
              ? payload.generationMode
              : null,
        }
      : {
          action: "edit",
          instruction: payload.instruction as string,
          base64Image: payload.base64Image as string,
          model,
        },
  );
  if (!gen.ok) {
    refundCredits(uid, cost, requestId);
    await flushStores();
    const status = gen.error === "unexpected_reference_image" || gen.error === "missing_reference_image" ? 422 : 502;
    return NextResponse.json({ error: gen.error }, { status });
  }

  const stored = await storeAvatarImage(gen.imageUrl, uid, requestId);
  if (!stored.ok) {
    refundCredits(uid, cost, requestId);
    await flushStores();
    return NextResponse.json({ error: "Image storage failed" }, { status: 502 });
  }

  await flushStores();
  return NextResponse.json({
    imageUrl: stored.url,
    creditsRemaining: getUserCredits(uid).creditsRemaining,
    creditCost: cost,
    requestId,
  });
}

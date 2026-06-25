import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/api/auth";
import { studioRateLimit } from "@/lib/api/rate-limit";
import { ensureHydrated, flushStores } from "@/lib/store";
import { createHeadshotFromPhoto, getUserCredits } from "@/lib/studio";
import { validateReferenceImage } from "@/lib/studio/validation";

const STUDIO_ERRORS: Record<string, number> = {
  insufficient_credits: 402,
  invalid_image_format: 400,
  image_too_large: 413,
};

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const auth = await requireApiUser(req);
  if (!auth.ok) return auth.response;

  const rl = studioRateLimit(auth.user.uid, "headshot");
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

  const referenceImage = body.referenceImage;
  if (typeof referenceImage !== "string") {
    return NextResponse.json({ error: "reference_image_required" }, { status: 400 });
  }

  const imgErr = validateReferenceImage(referenceImage);
  if (imgErr) {
    return NextResponse.json({ error: imgErr }, { status: STUDIO_ERRORS[imgErr] ?? 400 });
  }

  const requestId =
    req.headers.get("idempotency-key") ||
    `studio_headshot_${Date.now()}_${Math.random().toString(36).slice(2)}`;

  const result = await createHeadshotFromPhoto(auth.user.uid, referenceImage, requestId);

  if (!result.ok) {
    await flushStores();
    return NextResponse.json(
      { error: result.error },
      { status: STUDIO_ERRORS[result.error] ?? 422 },
    );
  }

  await flushStores();
  return NextResponse.json({
    avatar: result.value,
    creditsRemaining: getUserCredits(auth.user.uid).creditsRemaining,
  });
}

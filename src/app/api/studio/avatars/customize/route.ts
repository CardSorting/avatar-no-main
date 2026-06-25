import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/api/auth";
import { studioRateLimit } from "@/lib/api/rate-limit";
import { ensureHydrated, flushStores } from "@/lib/store";
import { customizeStudioAvatar, getUserCredits } from "@/lib/studio";
import { validateCustomization } from "@/lib/studio/validation";
import type { StudioCustomization } from "@/lib/studio/types";

const STUDIO_ERRORS: Record<string, number> = {
  insufficient_credits: 402,
  avatar_not_found: 404,
  invalid_art_style: 422,
  invalid_composition: 422,
  invalid_background: 422,
  invalid_expression: 422,
  invalid_accent_color: 422,
};

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const auth = await requireApiUser(req);
  if (!auth.ok) return auth.response;

  const rl = studioRateLimit(auth.user.uid, "customize");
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

  const headshotId = body.headshotId;
  const customization = body.customization as StudioCustomization | undefined;
  if (typeof headshotId !== "string" || !customization) {
    return NextResponse.json({ error: "headshot_id_and_customization_required" }, { status: 400 });
  }

  const customErr = validateCustomization(customization);
  if (customErr) return NextResponse.json({ error: customErr }, { status: 422 });

  const requestId =
    req.headers.get("idempotency-key") ||
    `studio_customize_${Date.now()}_${Math.random().toString(36).slice(2)}`;

  const result = await customizeStudioAvatar(auth.user.uid, headshotId, customization, requestId);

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

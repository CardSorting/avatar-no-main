import { NextResponse } from "next/server";
import { createUser } from "@/lib/db/user-store";
import { checkAuthRateLimit } from "@/lib/auth/rate-limit-middleware";
import { rejectCrossSiteMutation } from "@/lib/auth/request";
import { normalizeEmail, normalizeName, validateEmail, validateName, validatePassword } from "@/lib/auth/validation";
import { ensureUserCredits } from "@/lib/credits";
import { ensureHydrated, flushStores } from "@/lib/store";

/**
 * POST /api/auth/register — create a new user account.
 * Rate limited: 3 requests per 15 minutes per IP.
 */
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const crossSite = rejectCrossSiteMutation(req);
  if (crossSite) return crossSite;

  // Rate limit check
  const rateLimit = checkAuthRateLimit(req, "register");
  if (rateLimit) return rateLimit;

  let body: { email?: string; password?: string; name?: string };
  try {
    body = (await req.json()) as { email?: string; password?: string; name?: string };
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const email = normalizeEmail(body.email);
  const password = body.password;
  const name = normalizeName(body.name);

  const validationError = validateEmail(email) ?? validateName(name) ?? validatePassword(password);
  if (validationError) return NextResponse.json({ error: validationError }, { status: 400 });

  try {
    const user = await createUser(email, password!, name ?? undefined);
    try {
      await ensureHydrated();
      const wallet = ensureUserCredits(user.id);
      if (!wallet.ok) throw new Error(wallet.error);
      await flushStores();
    } catch (walletError) {
      // Account creation remains successful; the wallet mutation paths also
      // provision idempotently, so a transient wallet outage self-heals later.
      console.error("[auth] welcome wallet provisioning deferred:", walletError);
    }
    return NextResponse.json({ ok: true, user: { id: user.id, email: user.email, name: user.name } }, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Registration failed";
    if (msg === "ACCOUNT_EXISTS") {
      return NextResponse.json({ error: "An account with this email already exists" }, { status: 409 });
    }
    console.error("[auth] register failed:", err);
    return NextResponse.json({ error: "Registration failed" }, { status: 500 });
  }
}

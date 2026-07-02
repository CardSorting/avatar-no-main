import { NextResponse } from "next/server";
import { createUser } from "@/lib/db/user-store";
import { checkAuthRateLimit } from "@/lib/auth/rate-limit-middleware";

/**
 * POST /api/auth/register — create a new user account.
 * Rate limited: 3 requests per 15 minutes per IP.
 */
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  // Rate limit check
  const rateLimit = checkAuthRateLimit(req, "register");
  if (rateLimit) return rateLimit;

  let body: { email?: string; password?: string; name?: string };
  try {
    body = (await req.json()) as { email?: string; password?: string; name?: string };
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const email = body.email?.trim().toLowerCase();
  const password = body.password;
  const name = body.name?.trim();

  if (!email || !email.includes("@")) {
    return NextResponse.json({ error: "Valid email required" }, { status: 400 });
  }
  if (!password || password.length < 8) {
    return NextResponse.json({ error: "Password must be at least 8 characters" }, { status: 400 });
  }

  // In dev mode without PostgreSQL, accept anything
  if (process.env.STORE_BACKEND !== "postgres") {
    return NextResponse.json({ ok: true });
  }

  try {
    await createUser(email, password, name);
    return NextResponse.json({ ok: true });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Registration failed";
    if (msg.includes("already exists")) {
      return NextResponse.json({ error: "An account with this email already exists" }, { status: 409 });
    }
    console.error("[auth] register failed:", err);
    return NextResponse.json({ error: "Registration failed" }, { status: 500 });
  }
}
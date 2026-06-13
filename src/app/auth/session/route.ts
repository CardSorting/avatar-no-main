import { NextResponse } from "next/server";
import { verifyToken } from "@/lib/firebase/verify";
import { setSession, clearSession } from "@/lib/firebase/session";

/**
 * POST /auth/session  — exchange a verified Firebase ID token for a session cookie.
 * DELETE /auth/session — sign out.
 * Port of AvatarBackendWeb.AuthController (create/delete) + AuthSession.
 */
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  let body: { idToken?: unknown };
  try {
    body = (await req.json()) as { idToken?: unknown };
  } catch {
    return NextResponse.json({ error: "Missing idToken" }, { status: 400 });
  }

  const token = body.idToken;
  if (typeof token !== "string" || token.length === 0) {
    return NextResponse.json({ error: "Missing idToken" }, { status: 400 });
  }

  const result = await verifyToken(token);
  if (!result.ok) {
    return NextResponse.json(
      { error: "Invalid or expired Google sign-in. Please try again." },
      { status: 401 },
    );
  }

  const c = result.claims;
  await setSession({
    uid: c.sub,
    email: c.email ?? null,
    name: c.name ?? null,
    picture: c.picture ?? null,
  });

  return NextResponse.json({ ok: true, uid: c.sub });
}

export async function DELETE() {
  await clearSession();
  return NextResponse.json({ ok: true });
}

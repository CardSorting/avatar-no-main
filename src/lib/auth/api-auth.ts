import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "./auth.config";
import type { SessionUser } from "../types";

/**
 * API request authentication guard.
 * Uses Auth.js getServerSession() — validates the signed JWT session cookie
 * server-side. Auth.js provides CSRF protection automatically.
 */

export type AuthOutcome =
  | { ok: true; user: SessionUser }
  | { ok: false; response: NextResponse };

function unauthorized(message = "Unauthorized"): NextResponse {
  return NextResponse.json({ error: message }, { status: 401 });
}

/** Resolves the authenticated user from the Auth.js session cookie. */
export async function requireApiUser(_req: Request): Promise<AuthOutcome> {
  const session = await getServerSession(authOptions);
  if (!session?.user) {
    return { ok: false, response: unauthorized("Not authenticated") };
  }

  const uid = (session.user as { uid?: string }).uid ?? session.user.email ?? "";
  const user: SessionUser = {
    uid,
    email: session.user.email ?? null,
    name: session.user.name ?? null,
    picture: session.user.image ?? null,
  };

  return { ok: true, user };
}
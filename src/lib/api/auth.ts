import { NextResponse } from "next/server";
import { verifyToken } from "../firebase/verify";
import { currentUser } from "../firebase/session";
import type { SessionUser } from "../types";

/**
 * API request authentication.
 * Mirrors backend/lib/avatar_backend_web/plugs/firebase_auth.ex — protected
 * /api routes accept a `Authorization: Bearer <Firebase ID token>` header.
 * For browser-driven calls we also accept the session cookie as a fallback.
 */

export type AuthOutcome =
  | { ok: true; user: SessionUser }
  | { ok: false; response: NextResponse };

function unauthorized(message = "Unauthorized"): NextResponse {
  return NextResponse.json({ error: message }, { status: 401 });
}

/** Resolves the authenticated user for an API route, or an error response. */
export async function requireApiUser(req: Request): Promise<AuthOutcome> {
  const header = req.headers.get("authorization");
  if (header) {
    const result = await verifyToken(header);
    if (!result.ok) return { ok: false, response: unauthorized("Invalid or expired token") };
    const c = result.claims;
    return {
      ok: true,
      user: {
        uid: c.sub,
        email: c.email ?? null,
        name: c.name ?? null,
        picture: c.picture ?? null,
      },
    };
  }

  // Fallback: browser session cookie (same trust model as Phoenix session user).
  const user = await currentUser();
  if (user) return { ok: true, user };

  return { ok: false, response: unauthorized("Missing Authorization header") };
}

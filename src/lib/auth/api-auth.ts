import { NextResponse } from "next/server";
import type { SessionUser } from "../types";
import { currentUser } from "./session";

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
  const user = await currentUser();
  if (!user) {
    return { ok: false, response: unauthorized("Not authenticated") };
  }
  return { ok: true, user };
}

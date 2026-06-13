import { cookies } from "next/headers";
import crypto from "node:crypto";
import type { SessionUser } from "../types";

/**
 * Server session cookie.
 * Mirrors backend/lib/avatar_backend_web/auth_session.ex — after a Firebase ID
 * token is verified, we persist a minimal user record in a signed cookie and
 * read it back on protected routes (replacing Phoenix's encrypted session +
 * Plugs.FetchSessionUser).
 *
 * The cookie is HMAC-signed with SECRET_KEY_BASE so it cannot be forged.
 */

const COOKIE_NAME = "galx_session";
const MAX_AGE_SECONDS = 60 * 60 * 24 * 14; // 14 days

function secret(): string {
  return process.env.SECRET_KEY_BASE ?? "dev-insecure-secret-key-base-change-me";
}

function sign(payload: string): string {
  return crypto.createHmac("sha256", secret()).update(payload).digest("base64url");
}

function encode(user: SessionUser): string {
  const body = Buffer.from(JSON.stringify(user)).toString("base64url");
  return `${body}.${sign(body)}`;
}

function decode(value: string | undefined): SessionUser | null {
  if (!value) return null;
  const [body, sig] = value.split(".");
  if (!body || !sig) return null;
  const expected = sign(body);
  // constant-time compare
  if (sig.length !== expected.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  try {
    return JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as SessionUser;
  } catch {
    return null;
  }
}

/** Writes the session cookie (AuthSession.create). */
export async function setSession(user: SessionUser): Promise<void> {
  const jar = await cookies();
  jar.set(COOKIE_NAME, encode(user), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: MAX_AGE_SECONDS,
  });
}

/** Clears the session cookie (AuthSession.delete). */
export async function clearSession(): Promise<void> {
  const jar = await cookies();
  jar.delete(COOKIE_NAME);
}

/** Resolves the current user from the session cookie, or null. */
export async function currentUser(): Promise<SessionUser | null> {
  const jar = await cookies();
  return decode(jar.get(COOKIE_NAME)?.value);
}

export { COOKIE_NAME };

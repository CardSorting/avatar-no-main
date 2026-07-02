import { getServerSession } from "next-auth";
import { authOptions } from "./auth.config";
import type { SessionUser } from "../types";

/**
 * Server-side session helpers using Auth.js JWT sessions.
 * getServerSession() validates the session cookie server-side on every call.
 */

/** Resolves the current user from the Auth.js session cookie, or null. */
export async function currentUser(): Promise<SessionUser | null> {
  const session = await getServerSession(authOptions);
  if (!session?.user) return null;

  const uid = (session.user as { uid?: string }).uid ?? session.user.email ?? "";
  return {
    uid,
    email: session.user.email ?? null,
    name: session.user.name ?? null,
    picture: session.user.image ?? null,
  };
}
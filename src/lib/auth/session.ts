import { getServerSession } from "next-auth";
import { cache } from "react";
import { authOptions } from "./auth.config";
import type { SessionUser } from "../types";
import { getUserById } from "../db/user-store";

/**
 * Server-side session helpers using Auth.js JWT sessions.
 * getServerSession() validates the session cookie server-side on every call.
 */

/** Resolves the current user from the Auth.js session cookie, or null. */
export const currentUser = cache(async function currentUser(): Promise<SessionUser | null> {
  const session = await getServerSession(authOptions);
  if (!session?.user) return null;

  const uid = (session.user as { uid?: string }).uid ?? session.user.email ?? "";
  const account = await getUserById(uid);
  if (!account) return null;
  const authVersion = (session.user as { authVersion?: number }).authVersion ?? 1;
  if (account.authVersion !== authVersion) return null;
  return {
    uid: account.id,
    email: account.email,
    name: account.name,
    picture: null,
  };
});

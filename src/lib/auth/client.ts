"use client";

import { signIn, signOut as nextAuthSignOut } from "next-auth/react";

/**
 * Client-side auth helpers for Auth.js Credentials provider.
 */

/**
 * Signs in with email and password via Auth.js Credentials provider.
 * On success, redirects to /forge.
 */
export async function signInWithCredentials(email: string, password: string): Promise<void> {
  const result = await signIn("credentials", {
    email: email.trim().toLowerCase(),
    password,
    redirect: false,
  });

  if (!result || result.error) {
    throw new Error(result?.error === "CredentialsSignin"
      ? "Invalid email or password"
      : result?.error ?? "Sign-in failed");
  }
}

/** Signs the user out. Auth.js clears the session cookie server-side. */
export async function signOut(): Promise<void> {
  await nextAuthSignOut({ redirect: false });
}
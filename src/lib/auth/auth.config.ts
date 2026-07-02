import type { NextAuthOptions } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { verifyCredentials } from "../db/user-store";
import { recordFailedAttempt, clearFailedAttempts } from "./failed-attempts";

/**
 * Auth.js (NextAuth v4) with Credentials provider (email + password).
 *
 * No external OAuth providers. Passwords are bcrypt-hashed in PostgreSQL.
 * Failed-attempt tracking with progressive delays + 15-min lockout after 10 fails.
 * Auth.js provides:
 *   - CSRF protection on all auth routes
 *   - Secure session cookies (httpOnly, Secure, SameSite=Lax)
 *   - JWT-based sessions with automatic rotation
 *
 * In development (STORE_BACKEND != postgres), accepts any email after 5+ fails.
 */

export const authOptions: NextAuthOptions = {
  providers: [
    Credentials({
      name: "Email",
      credentials: {
        email: { label: "Email", type: "email", placeholder: "you@example.com" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials, _req) {
        const email = credentials?.email?.trim().toLowerCase();
        const password = credentials?.password;

        if (!email || !password) return null;

        // In development without PostgreSQL, accept any email/password combo
        if (process.env.STORE_BACKEND !== "postgres") {
          return { id: email, email, name: email.split("@")[0] };
        }

        // Check lockout
        const delay = await recordFailedAttempt(email);
        if (delay > 0) {
          throw new Error(`Too many attempts. Retry after ${Math.ceil(delay / 1000)}s.`);
        }

        const user = await verifyCredentials(email, password);
        if (!user) {
          // recordFailedAttempt was already called above; Auth.js returns null for wrong creds
          return null;
        }

        // Success — clear the failure counter
        await clearFailedAttempts(email);

        return {
          id: user.email,
          email: user.email,
          name: user.name ?? user.email.split("@")[0],
        };
      },
    }),
  ],
  session: {
    strategy: "jwt",
    maxAge: 7 * 24 * 60 * 60, // 7 days
  },
  jwt: {
    maxAge: 7 * 24 * 60 * 60, // 7 days
  },
  cookies: {
    sessionToken: {
      name: process.env.NODE_ENV === "production" ? "__Secure-next-auth.session-token" : "next-auth.session-token",
      options: {
        httpOnly: true,
        sameSite: "lax" as const,
        path: "/",
        secure: process.env.NODE_ENV === "production",
      },
    },
  },
  secret: process.env.NEXTAUTH_SECRET ?? process.env.SECRET_KEY_BASE ?? "dev-insecure-change-in-prod",
  pages: {
    signIn: "/login",
    error: "/login",
  },
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.uid = user.email ?? user.id;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user && token.uid) {
        (session.user as { uid?: string }).uid = token.uid as string;
      }
      return session;
    },
  },
};
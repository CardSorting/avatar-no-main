import type { NextAuthOptions } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { getUserById, verifyCredentials } from "../db/user-store";
import { loginLock } from "./failed-attempts";
import { normalizeEmail } from "./validation";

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
 * Accounts are real in both local-file and PostgreSQL modes.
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
        const email = normalizeEmail(credentials?.email);
        const password = credentials?.password;

        if (!email || !password) return null;

        const delay = await loginLock.check(email);
        if (delay > 0) {
          throw new Error(`Account temporarily locked. Try again in ${Math.ceil(delay / 60_000)} minute(s).`);
        }

        const user = await verifyCredentials(email, password);
        if (!user) {
          await loginLock.fail(email);
          return null;
        }

        await loginLock.clear(user.id);

        return {
          id: user.id,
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
  secret: process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET ?? process.env.SECRET_KEY_BASE ?? "dev-insecure-change-in-prod",
  pages: {
    signIn: "/login",
    error: "/login",
  },
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.uid = user.id;
        const account = await getUserById(user.id);
        token.authVersion = account?.authVersion ?? 1;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user && token.uid) {
        (session.user as { uid?: string }).uid = token.uid as string;
        (session.user as { authVersion?: number }).authVersion = Number(token.authVersion ?? 1);
      }
      return session;
    },
  },
};

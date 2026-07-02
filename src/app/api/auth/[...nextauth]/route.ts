import NextAuth from "next-auth";
import { authOptions } from "@/lib/auth/auth.config";

/**
 * Auth.js (NextAuth) route handler.
 * Serves /api/auth/* (signin, signout, session, callback, csrf, error).
 */
const handler = NextAuth(authOptions);
export { handler as GET, handler as POST };
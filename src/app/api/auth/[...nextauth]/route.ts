import NextAuth from "next-auth";
import { authOptions } from "@/lib/auth/auth.config";
import { checkAuthRateLimit } from "@/lib/auth/rate-limit-middleware";

/**
 * Auth.js (NextAuth) route handler.
 * Serves /api/auth/* (signin, signout, session, callback, csrf, error).
 */
const handler = NextAuth(authOptions);
export { handler as GET };

export async function POST(request: Request, context: unknown) {
  if (new URL(request.url).pathname.endsWith("/callback/credentials")) {
    const rateLimit = checkAuthRateLimit(request, "signin");
    if (rateLimit) return rateLimit;
  }
  return handler(request, context);
}

/**
 * Middleware helper for rate-limited auth endpoints.
 *
 * Wraps route handlers with IP-based rate limiting.
 *
 *   POST /api/auth/signin   — 5 req / 15 min per IP
 *   POST /api/auth/register — 3 req / 15 min per IP
 */

import { NextResponse } from "next/server";
import { checkRateLimit, getClientIp } from "./rate-limit";

const RATE_LIMITS = {
  signin: { max: 5, windowMs: 15 * 60 * 1000 },
  register: { max: 3, windowMs: 15 * 60 * 1000 },
} as const;

type Endpoint = keyof typeof RATE_LIMITS;

/**
 * Checks the rate limit for an auth endpoint. Returns a 429 response
 * if the limit is exceeded, or null if the request should proceed.
 */
export function checkAuthRateLimit(
  req: Request,
  endpoint: Endpoint,
): NextResponse | null {
  const ip = getClientIp(req);
  const key = `auth:${endpoint}:${ip}`;
  const cfg = RATE_LIMITS[endpoint];

  const result = checkRateLimit(key, cfg.max, cfg.windowMs);
  if (!result.allowed) {
    return NextResponse.json(
      {
        error: "Too many requests. Try again later.",
        retryAfter: Math.ceil((result.resetAt - Date.now()) / 1000),
      },
      {
        status: 429,
        headers: {
          "Retry-After": String(Math.ceil((result.resetAt - Date.now()) / 1000)),
          "X-RateLimit-Limit": String(cfg.max),
          "X-RateLimit-Remaining": "0",
        },
      },
    );
  }
  return null;
}
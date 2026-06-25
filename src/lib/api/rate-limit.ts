/**
 * In-process sliding-window rate limiter (per uid + action).
 * Mirrors marketplace bid limits (15/min) for studio expensive endpoints.
 */

const buckets = new Map<string, number[]>();

export type RateLimitResult = { ok: true } | { ok: false; error: "rate_limited"; retryAfterMs: number };

export function checkRateLimit(
  key: string,
  limit: number,
  windowMs: number,
): RateLimitResult {
  const now = Date.now();
  const hits = (buckets.get(key) ?? []).filter((t) => now - t < windowMs);
  if (hits.length >= limit) {
    return { ok: false, error: "rate_limited", retryAfterMs: Math.max(0, windowMs - (now - hits[0]!)) };
  }
  hits.push(now);
  buckets.set(key, hits);
  return { ok: true };
}

export function studioRateLimit(uid: string, action: string): RateLimitResult {
  const limits: Record<string, { limit: number; windowMs: number }> = {
    mint: { limit: 10, windowMs: 60_000 },
    sell: { limit: 10, windowMs: 60_000 },
    headshot: { limit: 5, windowMs: 60_000 },
    customize: { limit: 8, windowMs: 60_000 },
    publish: { limit: 3, windowMs: 60_000 },
  };
  const cfg = limits[action] ?? { limit: 20, windowMs: 60_000 };
  return checkRateLimit(`studio:${action}:${uid}`, cfg.limit, cfg.windowMs);
}

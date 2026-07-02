/**
 * In-memory rate limiter for auth endpoints.
 *
 * Tracks requests per IP per window. Lightweight enough for single-process
 * deployment. In production with multiple instances, replace with Redis or
 * a PostgreSQL-backed counter.
 */

interface Entry {
  count: number;
  resetAt: number;
}

const store = new Map<string, Entry>();

// Cleanup every 5 minutes to prevent memory leaks
const CLEANUP_INTERVAL = 5 * 60 * 1000;
let lastCleanup = Date.now();

function cleanup(): void {
  const now = Date.now();
  if (now - lastCleanup < CLEANUP_INTERVAL) return;
  lastCleanup = now;
  for (const [key, entry] of store) {
    if (now > entry.resetAt) store.delete(key);
  }
}

/**
 * Checks whether a request is rate limited.
 *
 * @param key      — unique key (usually "ip:endpoint")
 * @param maxReqs  — maximum requests allowed per window
 * @param windowMs — window duration in milliseconds
 * @returns true if the request should be allowed, false if rate limited
 */
export function checkRateLimit(
  key: string,
  maxReqs: number,
  windowMs: number,
): { allowed: boolean; remaining: number; resetAt: number } {
  cleanup();
  const now = Date.now();
  const existing = store.get(key);

  if (!existing || now > existing.resetAt) {
    const entry: Entry = { count: 1, resetAt: now + windowMs };
    store.set(key, entry);
    return { allowed: true, remaining: maxReqs - 1, resetAt: entry.resetAt };
  }

  existing.count += 1;
  if (existing.count > maxReqs) {
    return { allowed: false, remaining: 0, resetAt: existing.resetAt };
  }
  return { allowed: true, remaining: maxReqs - existing.count, resetAt: existing.resetAt };
}

/**
 * Resolves the client IP from the request headers.
 * Handles proxies (Cloudflare, Azure, etc.).
 */
export function getClientIp(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  const realIp = req.headers.get("x-real-ip");
  if (realIp) return realIp.trim();
  return "unknown";
}
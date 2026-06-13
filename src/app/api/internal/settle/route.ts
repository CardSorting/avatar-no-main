import { NextResponse } from "next/server";
import { settleDueAuctions } from "@/lib/marketplace";
import { ensureHydrated, flushStores } from "@/lib/store";

/**
 * POST|GET /api/internal/settle
 * Replaces backend/lib/avatar_backend/marketplace/settler.ex (the periodic
 * GenServer). On serverless there is no long-lived process, so settlement is
 * driven by an external scheduler (Vercel Cron, Cloud Scheduler, GitHub Action)
 * hitting this endpoint on an interval — the industry-standard serverless
 * pattern.
 *
 * Protected by SETTLE_CRON_SECRET: callers must send it as a Bearer token or
 * `?secret=` (Vercel Cron sends the configured Authorization header). When the
 * secret is unset (local dev) the route is open for manual testing.
 */
export const dynamic = "force-dynamic";

function authorized(req: Request): boolean {
  const secret = process.env.SETTLE_CRON_SECRET;
  if (!secret) return true; // open in dev
  const auth = req.headers.get("authorization");
  if (auth === `Bearer ${secret}`) return true;
  const url = new URL(req.url);
  return url.searchParams.get("secret") === secret;
}

async function handle(req: Request) {
  if (!authorized(req)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  await ensureHydrated();
  const result = settleDueAuctions();
  await flushStores();
  return NextResponse.json({ ok: true, ...result });
}

export async function POST(req: Request) {
  return handle(req);
}

export async function GET(req: Request) {
  return handle(req);
}

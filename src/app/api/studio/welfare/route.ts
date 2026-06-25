import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/api/auth";
import { ensureHydrated } from "@/lib/store";
import { studioWelfareSummary } from "@/lib/studio/welfare";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const auth = await requireApiUser(req);
  if (!auth.ok) return auth.response;

  await ensureHydrated();
  return NextResponse.json({ welfare: studioWelfareSummary(auth.user.uid) });
}

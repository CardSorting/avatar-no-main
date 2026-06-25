import { NextResponse } from "next/server";
import { ensureHydrated } from "@/lib/store";
import { listDiscoveryAsync } from "@/lib/studio/discovery";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  await ensureHydrated();

  const url = new URL(req.url);
  const limit = Math.min(Number(url.searchParams.get("limit") ?? 24), 100);
  const creatorId = url.searchParams.get("creatorId") ?? undefined;

  return NextResponse.json({
    collections: await listDiscoveryAsync({ limit, creatorId }),
  });
}

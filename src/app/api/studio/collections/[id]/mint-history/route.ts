import { NextResponse } from "next/server";
import { ensureHydrated } from "@/lib/store";
import { getCreatorCollection } from "@/lib/studio/store";
import { listForCollection } from "@/lib/studio/mint-history";

export const dynamic = "force-dynamic";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  await ensureHydrated();
  const { id } = await params;

  const collection = getCreatorCollection(id);
  if (!collection) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  const url = new URL(req.url);
  const limit = Math.min(Number(url.searchParams.get("limit") ?? 50), 100);

  return NextResponse.json({
    collectionId: id,
    mintHistory: listForCollection(id, limit),
  });
}

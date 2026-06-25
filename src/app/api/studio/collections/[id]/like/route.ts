import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/api/auth";
import { ensureHydrated, flushStores } from "@/lib/store";
import { toggleCollectionLike } from "@/lib/studio/likes";

export const dynamic = "force-dynamic";

export async function POST(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireApiUser(_req);
  if (!auth.ok) return auth.response;

  await ensureHydrated();
  const { id } = await params;

  const result = toggleCollectionLike(auth.user.uid, id);
  await flushStores();

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.error === "collection_not_found" ? 404 : 400 });
  }

  return NextResponse.json({ liked: result.liked, likesCount: result.likesCount });
}

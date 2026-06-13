import { NextResponse } from "next/server";
import { getBatch } from "@/lib/batches";
import { requireApiUser } from "@/lib/api/auth";

/**
 * GET /api/batches/:id
 * Port of AvatarBackendWeb.BatchController.show/2 (authenticated).
 * STATUS: returns the stub batch record (no real image generation yet — see
 * src/lib/batches/index.ts).
 */
export const dynamic = "force-dynamic";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireApiUser(req);
  if (!auth.ok) return auth.response;

  const { id } = await params;
  const batch = getBatch(id);
  if (!batch) return NextResponse.json({ error: "Batch not found" }, { status: 404 });
  if (batch.userId !== auth.user.uid) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  return NextResponse.json(batch);
}

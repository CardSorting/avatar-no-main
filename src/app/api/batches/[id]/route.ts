import { NextResponse } from "next/server";
import { getBatch } from "@/lib/batches";
import { batchDetail } from "@/lib/batches/orchestration";
import { requireApiUser } from "@/lib/api/auth";
import { ensureHydrated } from "@/lib/store";

/**
 * GET /api/batches/:id
 * Port of AvatarBackendWeb.BatchController.show/2 (authenticated).
 * Serves a multi-job orchestration batch (jobs + collection metrics + progress)
 * when the id belongs to one, falling back to the single-job forge batch record.
 */
export const dynamic = "force-dynamic";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireApiUser(req);
  if (!auth.ok) return auth.response;

  await ensureHydrated();

  const { id } = await params;

  // Multi-job orchestration batch (with jobs + progress).
  const detail = await batchDetail(id);
  if (detail) {
    if (detail.userId !== auth.user.uid) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    return NextResponse.json(detail);
  }

  // Legacy single-job forge batch.
  const batch = getBatch(id);
  if (!batch) return NextResponse.json({ error: "Batch not found" }, { status: 404 });
  if (batch.userId !== auth.user.uid) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  return NextResponse.json(batch);
}

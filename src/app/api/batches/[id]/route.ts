import { NextResponse } from "next/server";
import { batchDetail } from "@/lib/batches/orchestration";
import { requireApiUser } from "@/lib/api/auth";
import { ensureBatchesRecovered } from "@/lib/store";

/**
 * GET /api/batches/:id
 * Port of AvatarBackendWeb.BatchController.show/2 (authenticated).
 * Serves a multi-job orchestration batch (jobs + collection metrics + progress)
 * containing wait-time calculations and queue positions.
 */
export const dynamic = "force-dynamic";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireApiUser(req);
  if (!auth.ok) return auth.response;

  await ensureBatchesRecovered();

  const { id } = await params;

  // Serves unified orchestration batch (with jobs + progress + wait time).
  const detail = await batchDetail(id);
  if (!detail) {
    return NextResponse.json({ error: "Batch not found" }, { status: 404 });
  }
  if (detail.userId !== auth.user.uid) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  return NextResponse.json(detail);
}

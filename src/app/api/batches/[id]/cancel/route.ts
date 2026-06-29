import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/api/auth";
import { cancelBatch } from "@/lib/batches/orchestration";
import { ensureBatchesRecovered } from "@/lib/store";

/**
 * POST /api/batches/:id/cancel
 * Port of AvatarBackendWeb.BatchController.cancel/2 (authenticated).
 * Drops pending/waiting jobs, leaves running ones to finish.
 */
export const dynamic = "force-dynamic";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireApiUser(req);
  if (!auth.ok) return auth.response;

  await ensureBatchesRecovered();

  const { id } = await params;
  const result = cancelBatch(id, auth.user.uid);
  if (!result.ok) {
    const status = result.error === "not_found" ? 404 : result.error === "forbidden" ? 403 : 422;
    return NextResponse.json({ error: result.error }, { status });
  }
  return NextResponse.json({ ok: true });
}

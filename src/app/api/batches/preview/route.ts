import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/api/auth";
import { previewProgrammaticBatch } from "@/lib/batches/orchestration";

/**
 * POST /api/batches/preview
 * Port of AvatarBackendWeb.BatchController preview (authenticated, dry-run).
 * Expands a declarative generation program WITHOUT dispatching, returning the
 * projected job count, a collection summary, and a sample of expanded specs.
 *
 *   { "program": { "promptTemplate": "...", "variables": {...}, ... }, "sampleLimit": 10 }
 */
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const auth = await requireApiUser(req);
  if (!auth.ok) return auth.response;

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  if (body.program === undefined) return NextResponse.json({ error: "missing_program" }, { status: 400 });
  const sampleLimit = typeof body.sampleLimit === "number" ? body.sampleLimit : 10;

  const result = previewProgrammaticBatch(body.program, sampleLimit);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 422 });
  return NextResponse.json({
    totalJobs: result.totalJobs,
    collectionSummary: result.collectionSummary,
    sampleJobs: result.sampleJobs,
  });
}

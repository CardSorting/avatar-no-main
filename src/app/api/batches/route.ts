import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/api/auth";
import { createBatch, createCollectionBatch, createProgrammaticBatch } from "@/lib/batches/orchestration";
import { ensureBatchesRecovered } from "@/lib/store";

/**
 * POST /api/batches
 * Port of AvatarBackendWeb.BatchController.create/2 (authenticated).
 * Creates a multi-job batch and starts orchestration. Three shapes:
 *
 *   { "jobs": [{ "prompt": "...", "model": "..." }, ...] }            — flat batch
 *   { "collection": { "basePrompt": "...", "tiers": [{ "edits": [...] }] } } — tiered
 *   { "program": { "promptTemplate": "...", "variables": {...}, ... } } — programmatic
 *
 * Optional top-level "webhookUrl" delivers signed terminal/tier webhooks.
 */
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const auth = await requireApiUser(req);
  if (!auth.ok) return auth.response;

  await ensureBatchesRecovered();

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  const webhookUrl = typeof body.webhookUrl === "string" ? body.webhookUrl : null;

  let result;
  if (body.program !== undefined) {
    result = createProgrammaticBatch(auth.user.uid, body.program, { webhookUrl });
  } else if (body.collection && typeof body.collection === "object") {
    const c = body.collection as Record<string, unknown>;
    result = createCollectionBatch(auth.user.uid, {
      basePrompt: String(c.basePrompt ?? ""),
      baseModel: typeof c.baseModel === "string" ? c.baseModel : null,
      collectionId: typeof c.collectionId === "string" ? c.collectionId : null,
      tiers: Array.isArray(c.tiers)
        ? (c.tiers as Array<Record<string, unknown>>).map((t) => ({
            edits: Array.isArray(t.edits)
              ? (t.edits as Array<Record<string, unknown>>).map((e) => ({
                  prompt: String(e.prompt ?? ""),
                  styleId: typeof e.styleId === "string" ? e.styleId : null,
                  model: typeof e.model === "string" ? e.model : null,
                }))
              : [],
          }))
        : [],
      webhookUrl,
    });
  } else if (Array.isArray(body.jobs)) {
    // Flat API jobs are text-to-image only (prompt + model). Forge pulls with
    // catalog img2img go through pull.ts → createBatch with full generation spec.
    result = createBatch(
      auth.user.uid,
      (body.jobs as Array<Record<string, unknown>>).map((j) => ({
        prompt: String(j.prompt ?? ""),
        model: typeof j.model === "string" ? j.model : null,
      })),
      { webhookUrl },
    );
  } else {
    return NextResponse.json({ error: "missing_jobs_or_collection" }, { status: 400 });
  }

  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 422 });
  return NextResponse.json({ batch: result.batch }, { status: 201 });
}

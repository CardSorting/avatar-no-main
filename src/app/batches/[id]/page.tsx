import { redirect } from "next/navigation";
import { currentUser } from "@/lib/firebase/session";
import { getBatch, batchDetail } from "@/lib/batches/orchestration";
import { batchDetailToGenerationState, type BatchDetailResponse } from "@/lib/batches/client/stream-events";
import { notFound } from "next/navigation";
import { BatchReveal } from "@/components/BatchReveal";

/**
 * Batch reveal page. Replaces AvatarBackendWeb.BatchLive (/batches/:id).
 * Live generation progress via SSE + REST reconciliation (useBatchGeneration).
 */
export const dynamic = "force-dynamic";

export default async function BatchPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) redirect("/login");

  const { id } = await params;
  const batch = getBatch(id);
  if (!batch) notFound();
  if (batch.userId !== user.uid) redirect("/forge");

  const detail = await batchDetail(id);
  const live = detail ? batchDetailToGenerationState(detail as BatchDetailResponse) : null;
  const detailJobs = (detail as BatchDetailResponse | null)?.jobs;
  const job = Array.isArray(detailJobs) ? detailJobs[0] ?? null : null;

  return (
    <div className="mx-auto max-w-2xl px-4 py-12">
      <h1 className="text-2xl font-semibold">Generation reveal</h1>
      <p className="mt-1 text-sm text-gray-400">Batch {batch.id}</p>
      <BatchReveal
        batchId={batch.id}
        initialStatus={live?.status ?? batch.status}
        initialImageUrl={live?.imageUrl ?? (typeof job?.imageUrl === "string" ? job.imageUrl : null)}
        initialProgress={live?.progress ?? null}
        initialEstimatedWaitTime={live?.estimatedWaitTime ?? null}
        prompt={typeof job?.prompt === "string" ? job.prompt : ""}
      />
    </div>
  );
}

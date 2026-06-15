import { redirect } from "next/navigation";
import { currentUser } from "@/lib/firebase/session";
import { getBatch, listJobs } from "@/lib/batches/orchestration";
import { notFound } from "next/navigation";
import { BatchReveal } from "@/components/BatchReveal";

/**
 * Batch reveal page. Replaces AvatarBackendWeb.BatchLive (/batches/:id).
 * Live generation progress for a forge pull. Polls the batch status client-side.
 */
export const dynamic = "force-dynamic";

export default async function BatchPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) redirect("/login");

  const { id } = await params;
  const batch = getBatch(id);
  if (!batch) notFound();
  if (batch.userId !== user.uid) redirect("/forge");

  const jobs = listJobs(id);
  const job = jobs[0];
  return (
    <div className="mx-auto max-w-2xl px-4 py-12">
      <h1 className="text-2xl font-semibold">Generation reveal</h1>
      <p className="mt-1 text-sm text-gray-400">Batch {batch.id}</p>
      <BatchReveal
        batchId={batch.id}
        initialStatus={batch.status}
        initialImageUrl={job?.imageUrl ?? null}
        prompt={job?.prompt ?? ""}
      />
    </div>
  );
}

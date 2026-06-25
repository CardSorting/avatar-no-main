import { notFound, redirect } from "next/navigation";
import { currentUser } from "@/lib/firebase/session";
import { getBatch, batchDetail } from "@/lib/batches/orchestration";
import { batchDetailToGenerationState, type BatchDetailResponse } from "@/lib/batches/client/stream-events";
import { findCharacter, teasePortraitUrl } from "@/lib/gacha/catalog";
import { getCollectible } from "@/lib/gacha/registry";
import { ensureHydrated } from "@/lib/store";
import { PackOpeningReveal } from "@/components/PackOpeningReveal";
import type { RarityTier } from "@/lib/types";

export const dynamic = "force-dynamic";

const RARITY_TIERS = new Set(["ur", "ssr", "sr", "r"]);

function toRarityTier(value: string | null): RarityTier {
  return RARITY_TIERS.has(value ?? "") ? (value as RarityTier) : "r";
}

export default async function PackOpeningPage({
  params,
}: {
  params: Promise<{ collectibleId: string }>;
}) {
  await ensureHydrated();
  const user = await currentUser();
  if (!user) redirect("/login");

  const { collectibleId } = await params;
  const collectible = getCollectible(collectibleId);
  if (!collectible) notFound();
  if (collectible.ownerUid !== user.uid) redirect("/forge/collection");

  const character = findCharacter(collectible.characterId);
  const referenceImageUrl = character ? teasePortraitUrl(character) : null;
  const batch = collectible.batchId ? getBatch(collectible.batchId) : undefined;

  const detail = collectible.batchId ? await batchDetail(collectible.batchId) : null;
  const live = detail ? batchDetailToGenerationState(detail as BatchDetailResponse) : null;
  const detailJobs = (detail as BatchDetailResponse | null)?.jobs;
  const job = Array.isArray(detailJobs) ? detailJobs[0] ?? null : null;

  const status =
    collectible.status === "collected" ? "completed" : (live?.status ?? batch?.status ?? "pending");

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <PackOpeningReveal
        pack={{
          collectibleId: collectible.collectibleId,
          displayName: collectible.displayName ?? `${collectible.characterName ?? "Avatar"} pack`,
          characterName: collectible.characterName ?? character?.name ?? collectible.characterId,
          variationName: collectible.variationName ?? collectible.variationId,
          tier: toRarityTier(collectible.gachaTier),
          referenceImageUrl,
          imageUrl: collectible.imageUrl ?? live?.imageUrl ?? null,
        }}
        batch={{
          id: collectible.batchId,
          status,
          imageUrl: live?.imageUrl ?? (typeof job?.imageUrl === "string" ? job.imageUrl : null),
          prompt: typeof job?.prompt === "string" ? job.prompt : "",
          estimatedWaitTime: live?.estimatedWaitTime ?? undefined,
          progress: live?.progress ?? null,
          generationMode:
            job?.generationMode === "text_to_image" || job?.generationMode === "image_to_image"
              ? job.generationMode
              : null,
        }}
      />
    </div>
  );
}

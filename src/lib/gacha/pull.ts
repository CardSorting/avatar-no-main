import { loadIndex, findCharacter, teasePortraitUrl } from "./catalog";
import { resolvePullGenerationSpec } from "./generation-spec";
import { pick } from "./pool";
import { restore } from "./stock";
import { recordPull } from "./activity";
import { currentBanner } from "./rotation";
import { claimInstance, attachBatch, finalize, releaseCollectible } from "./registry";
import { recordWelfarePull } from "./welfare";
import { getUserCredits, spendCredits, refundCredits } from "../credits";
import { createBatch as createOrchestratedBatch, creditCost } from "../batches/orchestration";
import type { Batch } from "../batches/orchestration/model";
import { flushStores } from "../store";
import type { RarityTier } from "../types";

/**
 * Forge pull flow.
 * Port of AvatarBackend.Gacha.create_pull/1 + finalize_pull/7 (gacha.ex).
 *
 *   1. ensure pack affordable
 *   2. pick a (character, variation) from live stock
 *   3. charge pack credits (ledger spend)
 *   4. claim a unique instance (consumes stock, status=pending)
 *   5. enqueue async generation batch. Characters with custom reference art use
 *      img2img style-edit; mystery catalog portraits use text-to-image from the
 *      recipe prompt only (no placeholder reference).
 *   6. record community activity
 *
 * The pull returns immediately with a pending batch. The reveal page / forge UI
 * polls /api/batches/:id until the job completes. This mirrors the Elixir
 * Collector.watch(batch.id) + Registry.finalize flow.
 */

export type PullResult =
  | {
      ok: true;
      pull: {
        pullId: string;
        collectibleId: string;
        characterId: string;
        characterName: string;
        variationId: string;
        variationName: string;
        displayName: string;
        tier: RarityTier;
        imageUrl: string | null; // tease portrait shown while generating
      };
      batch: Batch;
      creditsRemaining: number;
    }
  | {
      ok: false;
      error:
        | "sold_out"
        | "rotation_exhausted"
        | "insufficient_credits"
        | "catalog_unavailable"
        | "missing_character_image";
    };

/** Pack cost = generate cost for the catalog model (Gacha.pack_cost/0). */
export function packCost(): number {
  let model: string | null = null;
  try {
    model = loadIndex().model;
  } catch {
    /* default */
  }
  return creditCost("generate", model);
}

export function createPull(uid: string): PullResult {
  let index;
  try {
    index = loadIndex();
  } catch {
    return { ok: false, error: "catalog_unavailable" };
  }

  const cost = packCost();

  // 1. Affordability check (Gacha.ensure_pack_affordable/2)
  const { creditsRemaining } = getUserCredits(uid);
  if (cost > 0 && creditsRemaining < cost) {
    return { ok: false, error: "insufficient_credits" };
  }

  // 2. Pick from featured banner stock only (Gacha.pick_pair/2)
  const banner = currentBanner();
  const featuredIds = new Set(banner.featured.map((c) => c.id));
  const picked = pick(banner.featuredCategory, banner.spotlightCharacterId, uid, featuredIds);
  if (!picked) {
    if (banner.pullSummary.rotationExhausted) {
      return { ok: false, error: "rotation_exhausted" };
    }
    return { ok: false, error: "sold_out" };
  }

  const character = findCharacter(picked.characterId);
  if (!character) return { ok: false, error: "sold_out" };

  const genSpec = resolvePullGenerationSpec(character, picked.variation);
  if ("error" in genSpec) {
    return { ok: false, error: genSpec.error };
  }

  const pullId = `pull_${cryptoRandom()}`;
  const displayName = `${character.name} \u2014 ${picked.variation.name}`;
  const referencePortrait = teasePortraitUrl(character);

  // 3. Charge credits (Gacha.charge_pack_credits/4)
  const spent = spendCredits(uid, cost, { model: index.model, requestId: pullId, action: "forge_pull" });
  if (!spent.ok) return { ok: false, error: "insufficient_credits" };

  // 4. Claim a unique instance (status=pending) — consumes stock. Refund on sold-out.
  const collectibleId = claimInstance(picked.characterId, picked.variation.id, uid, {
    displayName,
    characterName: character.name,
    variationName: picked.variation.name,
    gachaTier: picked.tier,
  });
  if (!collectibleId) {
    refundCredits(uid, cost, pullId);
    return { ok: false, error: "sold_out" };
  }

  // 5. Enqueue async generation — spec factory keeps prompt/mode/reference aligned.
  const batchRes = createOrchestratedBatch(
    uid,
    [
      {
        prompt: genSpec.prompt,
        model: index.model,
        gachaTier: picked.tier,
        referenceImage: genSpec.referenceImage,
        generationMode: genSpec.mode,
        characterId: genSpec.characterId,
        variationId: genSpec.variationId,
      },
    ],
    { creditCost: cost, pullId },
  );
  if (!batchRes.ok) {
    releaseCollectible(collectibleId);
    refundCredits(uid, cost, pullId);
    return { ok: false, error: "catalog_unavailable" };
  }
  const batch = batchRes.batch;
  attachBatch(collectibleId, batch.id);

  // 6. Record community activity (Gacha broadcasts -> Activity)
  recordPull({
    id: pullId,
    characterId: character.id,
    variationId: picked.variation.id,
    displayName,
    characterName: character.name,
    variationName: picked.variation.name,
    imageUrl: referencePortrait,
    tier: picked.tier,
    collectedAt: new Date().toISOString(),
    featuredPull: featuredIds.has(character.id),
  });

  recordWelfarePull(uid, picked.tier);

  return {
    ok: true,
    pull: {
      pullId,
      collectibleId,
      characterId: character.id,
      characterName: character.name,
      variationId: picked.variation.id,
      variationName: picked.variation.name,
      displayName,
      tier: picked.tier,
      imageUrl: referencePortrait,
    },
    batch,
    creditsRemaining: getUserCredits(uid).creditsRemaining,
  };
}

function cryptoRandom(): string {
  return Array.from({ length: 12 }, () => Math.floor(Math.random() * 16).toString(16)).join("");
}

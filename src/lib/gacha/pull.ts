import { loadIndex, findCharacter, teasePortraitUrl } from "./catalog";
import { pick } from "./pool";
import { restore } from "./stock";
import { recordPull } from "./activity";
import { currentBanner } from "./rotation";
import { claimInstance, attachBatch, finalize, releaseCollectible } from "./registry";
import { isMysteryPlaceholderPortrait, resolveGenerationReferenceImage } from "./mystery-portrait";
import { recipeToPrompt, recipeToPromptForMysteryCharacter, variationRecipe } from "./recipes";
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
 *   5. enqueue an async generation batch (recipe prompt over the reference
 *      portrait). On success the registry instance is finalized with the real
 *      generated image; on failure the claim is released and credits refunded.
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
        imageUrl: string | null; // reference portrait shown while generating
      };
      batch: Batch;
      creditsRemaining: number;
    }
  | { ok: false; error: "sold_out" | "insufficient_credits" | "catalog_unavailable" };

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

/** Reads the character reference portrait into a data URL for image-to-image. */
function referenceImageDataUrl(imagePath: string): string | null {
  return resolveGenerationReferenceImage(imagePath);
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

  // 2. Pick from current stock with banner spotlight rate-up (Gacha.pick_pair/2)
  const banner = currentBanner();
  const picked = pick(banner.featuredCategory, banner.spotlightCharacterId, uid);
  if (!picked) return { ok: false, error: "sold_out" };

  const character = findCharacter(picked.characterId);
  if (!character) return { ok: false, error: "sold_out" };

  const pullId = `pull_${cryptoRandom()}`;
  const displayName = `${character.name} \u2014 ${picked.variation.name}`;
  const referencePortrait = teasePortraitUrl(character);
  const mysteryPortrait = isMysteryPlaceholderPortrait(character.imagePath);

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

  // 5. Enqueue async generation: recipe prompt (style-edit) over the reference
  //    portrait (Gacha.job_spec/2 -> CollectionRecipes.recipe_to_prompt/3).
  const recipe = variationRecipe(picked.variation);
  const prompt = mysteryPortrait
    ? recipeToPromptForMysteryCharacter(picked.variation.name, recipe, character.name)
    : recipeToPrompt(picked.variation.name, recipe, character.name);
  const referenceImage = referenceImageDataUrl(character.imagePath);

  const batchRes = createOrchestratedBatch(
    uid,
    [{ prompt, model: index.model, gachaTier: picked.tier, referenceImage }],
    { creditCost: cost, pullId },
  );
  if (!batchRes.ok) {
    releaseCollectible(collectibleId);
    refundCredits(uid, cost, pullId);
    return { ok: false, error: "catalog_unavailable" };
  }
  const batch = batchRes.batch;
  // Associate the batch with the claim so /forge/collection can link
  // generating items, and finalize/release resolve by batch id
  // (Registry.attach_batch/2).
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
    collectedAt: new Date().toISOString(),
    featuredPull: character.category === banner.featuredCategory,
  });

  // Update per-user welfare counters by the pulled tier (Gacha drives
  // Pity/Spark/SrFloor.record_pull on every collected pull).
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

// attachBatch is imported directly from ./registry (no circular dependency —
// registry does not import pull).

function cryptoRandom(): string {
  return Array.from({ length: 12 }, () => Math.floor(Math.random() * 16).toString(16)).join("");
}

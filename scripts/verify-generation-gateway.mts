/**
 * Gateway + privacy layer verification (no network required; media optional).
 *
 * Run: npx tsx scripts/verify-generation-gateway.mts
 */
import {
  validateBeforeDispatch,
  validateJobSpecsForBatch,
  executeSyncAvatarGeneration,
  sanitizeProgramJobSpecPreview,
  activateChildJobPatch,
} from "../src/lib/generation/avatar-generation-gateway.ts";
import {
  toPublicJobView,
  toPublicBatchView,
  redactJobForPersistence,
  rehydrateJobReference,
} from "../src/lib/generation/job-views.ts";
import { findCharacter } from "../src/lib/gacha/catalog.ts";
import {
  coerceJobGenerationFields,
  resolvePullGenerationSpec,
} from "../src/lib/gacha/generation-spec.ts";
import { expand } from "../src/lib/batches/orchestration/programmatic.ts";
import type { AvatarJob, Batch } from "../src/lib/batches/orchestration/model.ts";

function assert(cond: boolean, msg: string) {
  if (!cond) {
    console.error("FAIL:", msg);
    process.exit(1);
  }
  console.log("ok  -", msg);
}

const baseJob = (overrides: Partial<AvatarJob> = {}): AvatarJob => ({
  id: "job_test",
  batchId: "batch_test",
  userId: "user_test",
  status: "pending",
  kind: "edit",
  prompt: "style edit",
  model: null,
  referenceImage: null,
  generationMode: "text_to_image",
  characterId: null,
  variationId: null,
  imageUrl: null,
  error: null,
  parentJobId: "job_parent",
  collectionId: null,
  styleId: null,
  styleTier: 1,
  gachaTier: null,
  attempts: 0,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
  ...overrides,
});

// --- activateChildJobPatch ---
const childPatch = activateChildJobPatch("https://cdn.example/out.png");
assert(childPatch.status === "pending", "child activation sets pending");
assert(childPatch.referenceImage === "https://cdn.example/out.png", "child inherits parent image");
assert(childPatch.generationMode === "image_to_image", "child activation sets image_to_image mode");
assert(childPatch.referenceStaged === false, "child activation clears referenceStaged");

const activated = { ...baseJob({ status: "waiting" }), ...childPatch };
assert(
  validateBeforeDispatch({
    prompt: activated.prompt,
    referenceImage: activated.referenceImage,
    generationMode: activated.generationMode,
  }) === null,
  "activated child passes dispatch validation",
);

// --- batch create-time validation ---
assert(
  validateJobSpecsForBatch([
    { prompt: "good", generationMode: "text_to_image", referenceImage: null },
    {
      prompt: "bad",
      generationMode: "text_to_image",
      referenceImage: "data:image/png;base64,abc",
    },
  ]) === "unexpected_reference_image",
  "batch ingress rejects mode/reference mismatch",
);

// --- persistence redaction ---
const inlineRef = "data:image/png;base64,abc123";
const withInline = baseJob({
  referenceImage: inlineRef,
  characterId: "moon_priestess",
  variationId: "v1",
});
const redacted = redactJobForPersistence(withInline);
assert(redacted.referenceImage === null, "inline reference stripped for persistence");
assert(redacted.referenceStaged === true, "referenceStaged flagged after redaction");

assert(
  redactJobForPersistence(baseJob({ referenceImage: "https://cdn.example/parent.png" }))
    .referenceImage === "https://cdn.example/parent.png",
  "CDN parent reference kept for recovery",
);

// --- public batch view omits webhookUrl ---
const publicBatch = toPublicBatchView({
  id: "batch_x",
  userId: "user_x",
  status: "running",
  totalJobs: 2,
  completedJobs: 0,
  failedJobs: 0,
  cancelledJobs: 0,
  webhookUrl: "https://evil.example/hook",
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
} satisfies Batch);
assert(!("webhookUrl" in publicBatch), "public batch view omits webhookUrl");
assert(publicBatch.userId === "user_x", "public batch view keeps userId for owner channels");

// --- catalog rehydrate round-trip (when media present) ---
const scholar = findCharacter("arcane_scholar");
if (scholar && scholar.variations[0]) {
  const spec = resolvePullGenerationSpec(scholar, scholar.variations[0]);
  if (!("error" in spec) && spec.mode === "image_to_image" && spec.referenceImage) {
    const staged = baseJob({
      referenceImage: null,
      referenceStaged: true,
      characterId: spec.characterId,
      variationId: spec.variationId,
      generationMode: spec.mode,
    });
    const hydrated = rehydrateJobReference(staged);
    assert(hydrated.referenceImage?.startsWith("data:"), "catalog rehydrate restores bytes");
    assert(
      validateBeforeDispatch(coerceJobGenerationFields(hydrated)) === null,
      "rehydrated job passes dispatch gate",
    );
    const roundTripped = redactJobForPersistence({
      ...hydrated,
      referenceImage: hydrated.referenceImage,
    });
    assert(roundTripped.referenceStaged && roundTripped.referenceImage === null, "redact after rehydrate");
    assert(
      rehydrateJobReference(roundTripped).referenceImage?.startsWith("data:"),
      "persist round-trip restores catalog bytes",
    );
  } else {
    console.log("skip - arcane_scholar media unavailable for rehydrate round-trip");
  }
} else {
  console.log("skip - arcane_scholar not in catalog for rehydrate round-trip");
}

// --- public job view ---
const publicView = toPublicJobView(withInline);
assert(publicView.referenceImage === null, "public view never includes reference bytes");
assert(publicView.hasReferenceImage === true, "public view exposes hasReferenceImage boolean");

// --- sync gateway ---
process.env.OPENROUTER_MOCK = "1";
const badSync = await executeSyncAvatarGeneration({
  action: "generate",
  prompt: "test",
  referenceImage: inlineRef,
  generationMode: "text_to_image",
});
assert(!badSync.ok && badSync.error === "unexpected_reference_image", "sync API rejects mismatch");

assert(
  (await executeSyncAvatarGeneration({
    action: "generate",
    prompt: "test prompt",
    generationMode: "text_to_image",
  })).ok,
  "sync text-to-image passes gateway in mock mode",
);

// --- programmatic ---
const preview = sanitizeProgramJobSpecPreview({
  prompt: "collection base",
  model: "anima",
  referenceImage: inlineRef,
  styleEdits: [{ id: "e1", prompt: "edit", model: null }],
});
assert(preview.hasReferenceImage === true, "preview reports hasReferenceImage");
assert(!("referenceImage" in preview), "preview omits referenceImage field");

const inlineProgram = expand(
  {
    promptTemplate: "portrait of {{name}}",
    variables: { name: ["hero"] },
    referenceImage: "data:image/png;base64,deadbeef",
  },
  { maxJobs: 10 },
);
assert(
  !inlineProgram.ok && inlineProgram.error === "inline_reference_image_not_supported",
  "programmatic expand rejects inline reference",
);

console.log("\nALL GENERATION GATEWAY CHECKS PASSED");

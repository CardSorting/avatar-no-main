/**
 * Gateway + privacy layer verification (no network, no media files required).
 *
 * Run: npx tsx scripts/verify-generation-gateway.mts
 */
import {
  validateBeforeDispatch,
  executeSyncAvatarGeneration,
  sanitizeProgramJobSpecPreview,
} from "../src/lib/generation/avatar-generation-gateway.ts";
import {
  activateChildJobPatch,
  redactJobForPersistence,
  toPublicJobView,
} from "../src/lib/generation/job-views.ts";
import type { AvatarJob } from "../src/lib/batches/orchestration/model.ts";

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

// --- activateChildJobPatch (collection tier fix) ---
const childPatch = activateChildJobPatch("https://cdn.example/out.png");
assert(childPatch.status === "pending", "child activation sets pending");
assert(childPatch.referenceImage === "https://cdn.example/out.png", "child inherits parent image");
assert(childPatch.generationMode === "image_to_image", "child activation sets image_to_image mode");

const waitingChild = baseJob({ status: "waiting", generationMode: "text_to_image" });
const activated = { ...waitingChild, ...activateChildJobPatch("https://cdn.example/out.png") };
const dispatchErr = validateBeforeDispatch({
  prompt: activated.prompt,
  referenceImage: activated.referenceImage,
  generationMode: activated.generationMode,
});
assert(dispatchErr === null, "activated child passes dispatch validation");

// --- persistence redaction ---
const inlineRef = "data:image/png;base64,abc123";
const withInline = baseJob({ referenceImage: inlineRef, characterId: "moon_priestess", variationId: "v1" });
const redacted = redactJobForPersistence(withInline);
assert(redacted.referenceImage === null, "inline reference stripped for persistence");
assert(redacted.referenceStaged === true, "referenceStaged flagged after redaction");

const cdnRef = baseJob({ referenceImage: "https://cdn.example/parent.png" });
const kept = redactJobForPersistence(cdnRef);
assert(kept.referenceImage === "https://cdn.example/parent.png", "CDN parent reference kept for recovery");

// --- public job view ---
const publicView = toPublicJobView(withInline);
assert(publicView.referenceImage === null, "public view never includes reference bytes");
assert(publicView.hasReferenceImage === true, "public view exposes hasReferenceImage boolean");

// --- sync gateway validation ---
process.env.OPENROUTER_MOCK = "1";

const badSync = await executeSyncAvatarGeneration({
  action: "generate",
  prompt: "test",
  referenceImage: inlineRef,
  generationMode: "text_to_image",
});
assert(!badSync.ok && badSync.error === "unexpected_reference_image", "sync API rejects mode/reference mismatch");

const goodSync = await executeSyncAvatarGeneration({
  action: "generate",
  prompt: "test prompt",
  generationMode: "text_to_image",
});
assert(goodSync.ok, "sync text-to-image passes gateway in mock mode");

// --- programmatic preview sanitize ---
const preview = sanitizeProgramJobSpecPreview({
  prompt: "collection base",
  model: "anima",
  referenceImage: inlineRef,
  styleEdits: [{ id: "e1", prompt: "edit", model: null }],
});
assert(preview.hasReferenceImage === true, "preview reports hasReferenceImage");
assert(!("referenceImage" in preview), "preview omits referenceImage field");
assert(preview.styleEditCount === 1, "preview includes style edit count");

console.log("\nALL GENERATION GATEWAY CHECKS PASSED");

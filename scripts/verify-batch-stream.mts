/**
 * Verifies batch generation client reducer + reveal phase machine.
 * Run: npx tsx scripts/verify-batch-stream.mts
 */
import {
  batchDetailToGenerationState,
  batchGenerationStatusLabel,
  derivePackRevealPhase,
  initialBatchGenerationState,
  jobSnapshotFromStreamPayload,
  packRevealStatusLabel,
  reduceBatchGenerationState,
  reconcileBatchGenerationState,
  shouldTrackBatchGeneration,
} from "../src/lib/batches/client/stream-events.ts";
import {
  clearImagePreloadCache,
  isImagePreloaded,
  markImagePreloadFailed,
  markImagePreloaded,
} from "../src/lib/batches/client/image-preload-cache.ts";
import { shouldPreloadRevealImage } from "../src/lib/batches/client/preload-policy.ts";

function assert(cond: boolean, msg: string) {
  if (!cond) {
    console.error("FAIL:", msg);
    process.exit(1);
  }
  console.log("ok  -", msg);
}

let state = initialBatchGenerationState({ status: "pending" });

state = reduceBatchGenerationState(state, "avatar_started", {});
assert(state.status === "running", "avatar_started → running");

state = reduceBatchGenerationState(state, "avatar_completed", {
  imageUrl: "https://cdn.example.com/file/b/a.png",
});
assert(state.status === "completed", "avatar_completed → completed");
assert(state.imageUrl?.includes("/file/b/"), "stores image url");

state = reduceBatchGenerationState(state, "generation_completed", {
  imageUrl: "https://cdn.example.com/file/b/other.png",
});
assert(state.imageUrl?.includes("/file/b/a.png"), "terminal idempotent on duplicate complete");

state = reduceBatchGenerationState(
  initialBatchGenerationState({ status: "pending" }),
  "generation_completed",
  { imageUrl: "https://cdn.example.com/x.png" },
);
assert(state.status === "completed", "legacy generation_completed alias works");

const polled = batchDetailToGenerationState({
  status: "completed",
  jobs: [{ status: "completed", imageUrl: "https://cdn.example.com/z.png" }],
  estimatedWaitTime: 3,
});
assert(polled.imageUrl === "https://cdn.example.com/z.png", "REST snapshot parses job image");

const merged = reconcileBatchGenerationState(
  initialBatchGenerationState({ status: "completed", imageUrl: "https://cdn.example.com/old.png" }),
  polled,
);
assert(merged.imageUrl === "https://cdn.example.com/z.png", "reconcile upgrades image on terminal batch");

assert(
  derivePackRevealPhase({
    opened: true,
    status: "completed",
    countdown: 0,
    imageUrl: "https://cdn.example.com/z.png",
    imageReady: true,
  }) === "revealed",
  "revealed when countdown done + image preloaded",
);

assert(
  derivePackRevealPhase({
    opened: true,
    status: "completed",
    countdown: 0,
    imageUrl: "https://cdn.example.com/z.png",
    imageReady: false,
  }) === "finalizing",
  "finalizing while preload in flight",
);

assert(
  derivePackRevealPhase({
    opened: true,
    status: "completed",
    countdown: 0,
    imageUrl: "https://cdn.example.com/z.png",
    imageReady: false,
    imagePreloadFailed: true,
  }) === "unavailable",
  "unavailable when CDN preload fails",
);

assert(
  packRevealStatusLabel("unavailable", 0, null, true).includes("could not be loaded"),
  "preload failure copy is user-facing",
);

assert(
  batchGenerationStatusLabel(
    initialBatchGenerationState({ status: "completed" }),
    false,
    true,
  ).includes("failed to load"),
  "batch reveal status surfaces preload failure",
);

assert(
  batchGenerationStatusLabel(
    initialBatchGenerationState({ status: "running" }),
    false,
    false,
    "Could not refresh generation status.",
  ) === "Could not refresh generation status.",
  "fetch errors surface in status label",
);

const missedComplete = reduceBatchGenerationState(
  initialBatchGenerationState({ status: "running" }),
  "batch_completed",
  { status: "completed", imageUrl: "https://cdn.example.com/recovered.png" },
);
assert(missedComplete.status === "completed", "batch_completed marks completed");
assert(missedComplete.imageUrl === "https://cdn.example.com/recovered.png", "batch_completed carries imageUrl from enriched payload");

const progress = reduceBatchGenerationState(
  initialBatchGenerationState({ status: "running" }),
  "batch_progress",
  { status: "running", imageUrl: "https://cdn.example.com/progress.png" },
);
assert(progress.imageUrl === "https://cdn.example.com/progress.png", "batch_progress merges enriched imageUrl");

assert(
  jobSnapshotFromStreamPayload({
    jobs: [{ imageUrl: "https://cdn.example.com/from-jobs.png" }],
  }).imageUrl === "https://cdn.example.com/from-jobs.png",
  "jobSnapshotFromStreamPayload reads nested jobs",
);

state = reduceBatchGenerationState(initialBatchGenerationState({ status: "pending" }), "batch_started", {});
assert(state.status === "running", "batch_started → running");

assert(
  shouldTrackBatchGeneration(initialBatchGenerationState({ status: "running" }), true),
  "tracks while running",
);

assert(
  shouldTrackBatchGeneration(
    initialBatchGenerationState({ status: "completed", imageUrl: null }),
    true,
  ),
  "tracks completed-without-image until URL arrives",
);

assert(
  !shouldTrackBatchGeneration(
    initialBatchGenerationState({
      status: "completed",
      imageUrl: "https://cdn.example.com/done.png",
    }),
    true,
  ),
  "stops tracking when completed with imageUrl",
);

clearImagePreloadCache();
markImagePreloaded("https://cdn.example.com/cached.png");
assert(isImagePreloaded("https://cdn.example.com/cached.png"), "preload cache marks loaded URLs");
markImagePreloadFailed("https://cdn.example.com/bad.png");
assert(!isImagePreloaded("https://cdn.example.com/bad.png"), "failed URL clears loaded state");

assert(
  packRevealStatusLabel("sealed", 0, null, false, true) === "Your avatar is generating…",
  "sealed pack shows background generation status",
);

assert(
  packRevealStatusLabel("sealed", 0, null, false, true, 33).includes("33%"),
  "sealed pack shows progress while generating",
);

const batchFailed = reduceBatchGenerationState(
  initialBatchGenerationState({ status: "running" }),
  "batch_failed",
  { error: "Provider timeout" },
);
assert(batchFailed.status === "failed", "batch_failed → failed");
assert(batchFailed.error === "Provider timeout", "batch_failed carries error message");

const withProgress = reduceBatchGenerationState(
  initialBatchGenerationState({ status: "running", progress: 10 }),
  "batch_progress",
  { status: "running", progress: 45 },
);
assert(withProgress.progress === 45, "batch_progress updates progress percent");

assert(
  batchGenerationStatusLabel(
    initialBatchGenerationState({ status: "running", progress: 42 }),
    false,
    false,
  ).includes("42%"),
  "generating status shows progress percent",
);

assert(
  shouldPreloadRevealImage("https://cdn.example.com/file/b/avatars/u/x.png", "running"),
  "preloads generated avatar paths while running",
);

assert(
  !shouldPreloadRevealImage("https://cdn.example.com/portraits/ref.png", "running"),
  "skips preload for non-generated reference URLs",
);

console.log("\nALL BATCH STREAM CLIENT CHECKS PASSED");

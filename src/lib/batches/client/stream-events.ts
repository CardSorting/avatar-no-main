/**
 * Client-side batch generation stream contract.
 *
 * Normalizes orchestrator SSE event names (avatar_*) and legacy aliases
 * (generation_*) into a single reducer — a common event-stream pattern used by
 * and similar APIs that version event names while keeping one consumer.
 */

import type { GenerationMode } from "../../gacha/generation-spec";

export type BatchGenerationStatus = "pending" | "running" | "completed" | "failed" | "cancelled";

export interface BatchJobSnapshot {
  imageUrl: string | null;
  error: string | null;
}

export interface BatchGenerationState {
  status: BatchGenerationStatus;
  imageUrl: string | null;
  error: string | null;
  estimatedWaitTime: number | null;
  /** Batch completion 0–100 from orchestrator progress events. */
  progress: number | null;
}

export type BatchJobRow = {
  imageUrl?: string | null;
  error?: string | null;
  status?: string;
  kind?: string;
  prompt?: string;
  generationMode?: GenerationMode | null;
  styleTier?: number | null;
  updatedAt?: string | null;
};

export interface BatchDetailResponse {
  status?: string;
  progress?: number;
  /** Enriched top-level URL from orchestrator progress payloads. */
  imageUrl?: string | null;
  jobs?: BatchJobRow[];
  estimatedWaitTime?: number;
}

/** SSE event names the browser must subscribe to (see useEventStream). */
export const BATCH_SSE_EVENT_NAMES = [
  "generation_started",
  "generation_completed",
  "generation_failed",
  "avatar_started",
  "avatar_completed",
  "avatar_failed",
  "avatar_queued",
  "batch_started",
  "batch_progress",
  "batch_completed",
  "batch_failed",
  "batch_cancelled",
  "collection_tier_completed",
] as const;

/** Terminal SSE events that should trigger REST reconciliation. */
export const TERMINAL_BATCH_SSE_EVENTS = new Set([
  "avatar_completed",
  "generation_completed",
  "avatar_failed",
  "generation_failed",
  "batch_completed",
  "batch_failed",
  "batch_cancelled",
]);

export function isTerminalBatchStreamEvent(event: string): boolean {
  return TERMINAL_BATCH_SSE_EVENTS.has(event);
}

/** Keep tracking until terminal, or completed-without-image (missed avatar_completed). */
export function shouldTrackBatchGeneration(
  state: BatchGenerationState,
  enabled = true,
): boolean {
  if (!enabled) return false;
  if (!isBatchTerminal(state.status)) return true;
  return state.status === "completed" && !state.imageUrl;
}

const TERMINAL: ReadonlySet<BatchGenerationStatus> = new Set(["completed", "failed", "cancelled"]);

export function isBatchTerminal(status: BatchGenerationStatus): boolean {
  return TERMINAL.has(status);
}

export function isBatchGenerating(status: BatchGenerationStatus): boolean {
  return status === "pending" || status === "running";
}

function normalizeProgress(raw: number | undefined | null): number | null {
  if (typeof raw !== "number" || !Number.isFinite(raw)) return null;
  // Orchestrator emits 0–1 fractions; API may also send 0–100 integers.
  const pct = raw <= 1 ? raw * 100 : raw;
  return Math.min(100, Math.max(0, Math.round(pct)));
}

function normalizeStatus(raw: string | undefined | null): BatchGenerationStatus | null {
  if (raw === "pending" || raw === "running" || raw === "completed" || raw === "failed" || raw === "cancelled") {
    return raw;
  }
  return null;
}

/** Prefer highest style tier, then latest completion; mirrors orchestrator primaryCompletedJob. */
function pickPrimaryJob(jobs: BatchDetailResponse["jobs"]): BatchJobSnapshot {
  if (!jobs?.length) return { imageUrl: null, error: null };

  const completed = jobs.filter(
    (j) => j.status === "completed" && typeof j.imageUrl === "string" && j.imageUrl !== "",
  );
  if (completed.length > 0) {
    const best = completed.reduce((a, b) => {
      const aTier = a.styleTier ?? (a.kind === "edit" ? 1 : 0);
      const bTier = b.styleTier ?? (b.kind === "edit" ? 1 : 0);
      if (bTier !== aTier) return bTier > aTier ? b : a;
      const aAt = a.updatedAt ?? "";
      const bAt = b.updatedAt ?? "";
      return bAt >= aAt ? b : a;
    });
    return {
      imageUrl: best.imageUrl!,
      error: typeof best.error === "string" && best.error !== "" ? best.error : null,
    };
  }

  const job = jobs[0];
  return {
    imageUrl: typeof job?.imageUrl === "string" && job.imageUrl !== "" ? job.imageUrl : null,
    error: typeof job?.error === "string" && job.error !== "" ? job.error : null,
  };
}

export function initialBatchGenerationState(input: {
  status?: string;
  imageUrl?: string | null;
  error?: string | null;
  estimatedWaitTime?: number | null;
  progress?: number | null;
}): BatchGenerationState {
  return {
    status: normalizeStatus(input.status) ?? "pending",
    imageUrl: input.imageUrl ?? null,
    error: input.error ?? null,
    estimatedWaitTime:
      typeof input.estimatedWaitTime === "number" && input.estimatedWaitTime > 0
        ? input.estimatedWaitTime
        : null,
    progress: normalizeProgress(input.progress ?? null),
  };
}

/** Maps GET /api/batches/:id JSON into generation state (REST reconciliation). */
export function batchDetailToGenerationState(data: BatchDetailResponse): BatchGenerationState {
  const job = pickPrimaryJob(data.jobs);
  const topImage =
    typeof data.imageUrl === "string" && data.imageUrl !== "" ? data.imageUrl : null;
  const imageUrl = job.imageUrl ?? topImage;
  const batchStatus = normalizeStatus(data.status);
  const jobStatus = normalizeStatus(data.jobs?.[0]?.status);

  let status: BatchGenerationStatus =
    batchStatus ?? jobStatus ?? (imageUrl ? "completed" : job.error ? "failed" : "pending");

  if (batchStatus === "running" || jobStatus === "running") status = "running";
  if (job.error && status !== "completed") status = "failed";

  return {
    status,
    imageUrl,
    error: job.error,
    estimatedWaitTime:
      typeof data.estimatedWaitTime === "number" && data.estimatedWaitTime > 0
        ? data.estimatedWaitTime
        : null,
    progress: normalizeProgress(data.progress),
  };
}

type StreamPayload = {
  imageUrl?: string | null;
  error?: string | null;
  status?: string;
  progress?: number;
  estimatedWaitTime?: number;
  jobs?: BatchJobRow[];
};

function mergePreferringDefined<T>(prev: T, next: T | undefined | null): T {
  return next === undefined || next === null ? prev : (next as T);
}

/** Extracts job fields from SSE payloads (avatar_* events or enriched batch_progress). */
export function jobSnapshotFromStreamPayload(payload: StreamPayload): BatchJobSnapshot {
  if (typeof payload.imageUrl === "string" && payload.imageUrl !== "") {
    return {
      imageUrl: payload.imageUrl,
      error: typeof payload.error === "string" ? payload.error : null,
    };
  }
  return pickPrimaryJob(payload.jobs);
}

/**
 * Pure reducer for SSE frames and poll reconciliation.
 * Idempotent: terminal states are not overwritten by stale progress frames.
 */
export function reduceBatchGenerationState(
  state: BatchGenerationState,
  event: string,
  payload: StreamPayload,
): BatchGenerationState {
  if (isBatchTerminal(state.status) && event === "batch_progress") {
    return state;
  }

  const completed = event === "avatar_completed" || event === "generation_completed";
  const failed = event === "avatar_failed" || event === "generation_failed";
  const started = event === "avatar_started" || event === "generation_started";

  if (completed) {
    const job = jobSnapshotFromStreamPayload(payload);
    if (isBatchTerminal(state.status) && state.status !== "failed") {
      if (!state.imageUrl && job.imageUrl) {
        return { ...state, imageUrl: job.imageUrl, error: null, progress: state.progress ?? 100 };
      }
      return state;
    }
    // Job finished — enrich URL but keep batch status until batch_completed (multi-job safe).
    const batchStatus = normalizeStatus(payload.status);
    return {
      ...state,
      status: batchStatus ?? state.status,
      imageUrl: mergePreferringDefined(state.imageUrl, job.imageUrl ?? null),
      error: null,
    };
  }

  if (failed) {
    if (state.status === "failed" || state.status === "cancelled") {
      return state;
    }
    const job = jobSnapshotFromStreamPayload(payload);
    return {
      ...state,
      status: "failed",
      error: mergePreferringDefined(state.error, job.error ?? payload.error ?? "Generation failed"),
    };
  }

  if (started || event === "batch_started") {
    return { ...state, status: "running" };
  }

  if (event === "batch_completed") {
    const job = jobSnapshotFromStreamPayload(payload);
    return {
      ...state,
      status: state.status === "failed" ? "failed" : "completed",
      imageUrl: mergePreferringDefined(state.imageUrl, job.imageUrl ?? null),
      error: state.status === "failed" ? state.error : null,
      progress: state.status === "failed" ? state.progress : 100,
    };
  }

  if (event === "batch_failed" || event === "batch_cancelled") {
    const job = jobSnapshotFromStreamPayload(payload);
    if (event === "batch_cancelled") {
      return { ...state, status: "cancelled" };
    }
    return {
      ...state,
      status: "failed",
      error: mergePreferringDefined(state.error, job.error ?? payload.error ?? "Generation failed"),
    };
  }

  if (event === "batch_progress") {
    const nextStatus = normalizeStatus(payload.status);
    const job = jobSnapshotFromStreamPayload(payload);
    return {
      status: nextStatus ?? state.status,
      imageUrl: mergePreferringDefined(state.imageUrl, job.imageUrl ?? null),
      error: mergePreferringDefined(state.error, job.error ?? null),
      estimatedWaitTime:
        typeof payload.estimatedWaitTime === "number" && payload.estimatedWaitTime > 0
          ? payload.estimatedWaitTime
          : state.estimatedWaitTime,
      progress: normalizeProgress(payload.progress) ?? state.progress,
    };
  }

  return state;
}

/** Merges poll snapshot into current state without regressing terminal status. */
export function reconcileBatchGenerationState(
  current: BatchGenerationState,
  incoming: BatchGenerationState,
): BatchGenerationState {
  if (isBatchTerminal(current.status)) {
    return {
      status: current.status,
      imageUrl: incoming.imageUrl ?? current.imageUrl,
      error: incoming.error ?? current.error,
      estimatedWaitTime: incoming.estimatedWaitTime ?? current.estimatedWaitTime,
      progress: incoming.progress ?? current.progress,
    };
  }
  return incoming;
}

export type PackRevealPhase =
  | "sealed"
  | "countdown"
  | "finalizing"
  | "revealed"
  | "unavailable"
  | "failed"
  | "cancelled";

/** Gacha-style reveal phases (countdown theatrics + preload gate). */
export function derivePackRevealPhase(input: {
  opened: boolean;
  status: BatchGenerationStatus;
  countdown: number;
  imageUrl: string | null;
  imageReady: boolean;
  imagePreloadFailed?: boolean;
  imageRenderFailed?: boolean;
}): PackRevealPhase {
  if (!input.opened) return "sealed";
  if (input.status === "cancelled") return "cancelled";
  if (input.status === "failed") return "failed";
  if (input.countdown > 0) return "countdown";
  if (!isBatchTerminal(input.status)) return "finalizing";
  if (!input.imageUrl) return "finalizing";
  if (input.imagePreloadFailed || input.imageRenderFailed) return "unavailable";
  if (input.imageUrl && !input.imageReady) return "finalizing";
  return "revealed";
}

export function packRevealStatusLabel(
  phase: PackRevealPhase,
  countdown: number,
  error: string | null,
  imagePreloadFailed = false,
  backgroundGenerating = false,
  progress: number | null = null,
  generationMode: GenerationMode | null = null,
): string {
  switch (phase) {
    case "sealed":
      if (backgroundGenerating) {
        const modeHint =
          generationMode === "text_to_image" ? "Forging from recipe…" : "Stylizing portrait…";
        if (progress != null && progress > 0) {
          return `${modeHint} ${progress}%`;
        }
        return modeHint;
      }
      return "Ready to open.";
    case "countdown":
      return `Revealing in ${countdown}s…`;
    case "finalizing":
      return generationMode === "text_to_image"
        ? "Forging your avatar…"
        : "Finalizing your avatar…";
    case "failed":
      return `Generation failed${error ? `: ${error}` : ""}. Credits were refunded.`;
    case "cancelled":
      return "Generation cancelled.";
    case "unavailable":
      return imagePreloadFailed
        ? "Generated image could not be loaded. View it in My avatars or check your CDN."
        : "Generated image unavailable.";
    case "revealed":
      return "Added to My avatars.";
  }
}

/** Status copy for non-pack batch reveal surfaces. */
export function batchGenerationStatusLabel(
  state: BatchGenerationState,
  imageReady: boolean,
  imagePreloadFailed = false,
  fetchError: string | null = null,
): string {
  if (fetchError) return fetchError;
  if (state.status === "failed") {
    return `Generation failed${state.error ? `: ${state.error}` : ""}. Credits were refunded.`;
  }
  if (state.status === "cancelled") {
    return "Generation cancelled.";
  }
  if (state.status === "completed") {
    if (imagePreloadFailed) {
      return "Generated, but the image failed to load. Check CDN or open My avatars.";
    }
    if (!imageReady) return "Loading generated image…";
    return "Done — added to My avatars.";
  }
  if (state.progress != null && state.progress > 0) {
    return `Your avatar is being generated… ${state.progress}%`;
  }
  return "Your avatar is being generated…";
}

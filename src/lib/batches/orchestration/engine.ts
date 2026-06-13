import crypto from "node:crypto";
import { handleAvatar } from "../../generation/openrouter";
import { storeAvatarImage } from "../../generation/image-storage";
import { broadcast, topics } from "../../events/bus";
import { deliverWebhook } from "./webhook";
import { persistRecord, loadAllRecords } from "./store";
import {
  type AvatarJob,
  type Batch,
  type JobStatus,
  type JobKind,
  batchFinished,
  batchProgress,
  batchToMap,
  jobToMap,
  batchLimits,
} from "./model";

/**
 * In-process multi-job batch orchestration engine.
 * Faithful port of backend/lib/avatar_backend/batches/{orchestrator,scheduler,
 * queue,job_runner}.ex collapsed into a single async engine for the Node
 * runtime (the Elixir version used a GenServer-per-batch + DynamicSupervisor +
 * a global Scheduler GenServer + Cloud Tasks Queue).
 *
 * Preserved behaviour:
 *   - Global + per-user concurrency caps (a capped user does not block others).
 *   - Tiered jobs: `waiting` edit jobs activate to `pending` when their parent
 *     base job completes, inheriting the parent's image as their reference.
 *   - Idempotent terminal callbacks; counts tracked on the batch.
 *   - SSE broadcasts on batch + user topics (batch_started, avatar_started/
 *     completed/failed/queued, batch_progress, collection_tier_completed, and
 *     terminal batch_completed/batch_failed/batch_cancelled).
 *   - Terminal + tier events fire signed webhooks.
 *   - Cancellation drops pending/waiting jobs and leaves running ones.
 *
 * CONSISTENCY CAVEAT (see MIGRATION.md): single-process, in-memory — exactly
 * the single-BEAM-node model. Multi-instance would need a shared queue/store
 * behind this same interface; the existing Firestore doc-store pattern applies.
 */

interface BatchState {
  batch: Batch;
  jobs: Map<string, AvatarJob>;
  notifiedTiers: Set<number>;
  cancelled: boolean;
}

const batches = new Map<string, BatchState>();

// ---- global scheduler state ----
let globalInFlight = 0;
const perUserInFlight = new Map<string, number>();
// Pending dispatch queue: ordered job refs awaiting a concurrency slot.
const queue: Array<{ batchId: string; jobId: string; userId: string }> = [];

function genId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(8).toString("hex")}`;
}

function now(): string {
  return new Date().toISOString();
}

/** Persists the full batch+jobs record (durability + recovery snapshot). */
function persist(state: BatchState): void {
  persistRecord({ batch: state.batch, jobs: [...state.jobs.values()] });
}

// ---- broadcasting ----

function emit(batch: Batch, event: string, payload: Record<string, unknown>): void {
  broadcast(topics.batch(batch.id), event, payload);
  broadcast(topics.user(batch.userId), event, payload);
}

function progressPayload(state: BatchState): Record<string, unknown> {
  const map = batchToMap(state.batch);
  const metrics = collectionMetrics(state);
  return metrics ? { ...map, collection: metrics } : map;
}

function emitTerminal(state: BatchState, event: string): void {
  const payload = progressPayload(state);
  emit(state.batch, event, payload);
  deliverWebhook(state.batch, event, payload);
}

// ---- collection metrics (Batches.batch_collection_metrics/1) ----

function collectionMetrics(state: BatchState): Record<string, unknown> | null {
  const edits = [...state.jobs.values()].filter((j) => j.kind === "edit");
  if (edits.length === 0) return null;
  const tiers: Record<number, number> = {};
  let completed = 0;
  let failed = 0;
  let waiting = 0;
  let running = 0;
  for (const j of edits) {
    const tier = j.styleTier ?? 1;
    tiers[tier] = (tiers[tier] ?? 0) + 1;
    if (j.status === "completed") completed++;
    else if (j.status === "failed") failed++;
    else if (j.status === "waiting") waiting++;
    else if (j.status === "pending" || j.status === "dispatched" || j.status === "running") running++;
  }
  return {
    totalEdits: edits.length,
    maxTier: Math.max(0, ...Object.keys(tiers).map(Number)),
    tiers,
    completedEdits: completed,
    failedEdits: failed,
    waitingEdits: waiting,
    runningEdits: running,
  };
}

// ---- scheduler (Scheduler.enqueue/drain/done) ----

function enqueue(state: BatchState, jobs: AvatarJob[]): void {
  for (const job of jobs) {
    queue.push({ batchId: state.batch.id, jobId: job.id, userId: job.userId });
  }
  drain();
}

function releaseSlot(userId: string): void {
  globalInFlight = Math.max(globalInFlight - 1, 0);
  const n = perUserInFlight.get(userId) ?? 0;
  if (n <= 1) perUserInFlight.delete(userId);
  else perUserInFlight.set(userId, n - 1);
}

function reserveSlot(userId: string): void {
  globalInFlight += 1;
  perUserInFlight.set(userId, (perUserInFlight.get(userId) ?? 0) + 1);
}

/** Drains the pending queue, dispatching jobs while concurrency slots allow. */
function drain(): void {
  const limits = batchLimits();
  const kept: typeof queue = [];

  while (queue.length > 0) {
    const entry = queue.shift()!;
    if (globalInFlight >= limits.maxGlobalConcurrency) {
      kept.push(entry);
      continue;
    }
    if ((perUserInFlight.get(entry.userId) ?? 0) >= limits.maxPerUserConcurrency) {
      kept.push(entry); // user at cap — skip, do not head-of-line block
      continue;
    }
    const state = batches.get(entry.batchId);
    const job = state?.jobs.get(entry.jobId);
    if (!state || !job || job.status !== "pending") continue; // cancelled/advanced → drop
    reserveSlot(entry.userId);
    void dispatch(state, job);
  }
  // Re-queue the entries we couldn't dispatch this pass.
  queue.push(...kept);
}

/** Runs a single job through generation, then reports the terminal result. */
async function dispatch(state: BatchState, job: AvatarJob): Promise<void> {
  updateJob(state, job.id, { status: "dispatched" });
  // worker "starts"
  report(state.batch.id, job.id, "started", {});
  const requestId = `${state.batch.id}_${job.id}`;
  try {
    const gen = await handleAvatar({
      action: "generate",
      prompt: job.prompt,
      model: job.model ?? undefined,
      referenceImage: job.referenceImage,
    });
    if (!gen.ok) {
      report(state.batch.id, job.id, "failed", { error: gen.error });
      return;
    }
    const stored = await storeAvatarImage(gen.imageUrl, job.userId, requestId);
    if (!stored.ok) {
      report(state.batch.id, job.id, "failed", { error: stored.error });
      return;
    }
    report(state.batch.id, job.id, "completed", { imageUrl: stored.url });
  } catch (e) {
    report(state.batch.id, job.id, "failed", { error: String(e) });
  }
}

// ---- job/batch mutation helpers ----

function updateJob(state: BatchState, jobId: string, patch: Partial<AvatarJob>): AvatarJob | null {
  const job = state.jobs.get(jobId);
  if (!job) return null;
  Object.assign(job, patch, { updatedAt: now() });
  return job;
}

// ---- event application (Orchestrator.apply_event) ----

/** Reports a worker event for a job (Batches.report/3 → Orchestrator). Idempotent. */
export function report(
  batchId: string,
  jobId: string,
  event: "started" | "completed" | "failed",
  attrs: { imageUrl?: string | null; error?: string } = {},
): void {
  const state = batches.get(batchId);
  if (!state) return;
  const job = state.jobs.get(jobId);
  if (!job) return;
  // Idempotent: ignore duplicate/late terminal callbacks.
  if (job.status === "completed" || job.status === "failed" || job.status === "cancelled") return;

  if (event === "started") {
    updateJob(state, jobId, { status: "running" });
    emit(state.batch, "avatar_started", jobToMap(job));
    persist(state);
    return;
  }

  if (event === "completed") {
    const imageUrl = attrs.imageUrl ?? null;
    updateJob(state, jobId, { status: "completed", imageUrl });
    state.batch.completedJobs += 1;
    state.batch.updatedAt = now();
    releaseSlot(job.userId);
    emit(state.batch, "avatar_completed", jobToMap(job));
    emit(state.batch, "batch_progress", progressPayload(state));
    if (imageUrl && imageUrl.trim() !== "") activateChildren(state, job, imageUrl);
    else failWaitingChildren(state, job.id, "parent generation completed without an image");
    maybeNotifyTier(state, job);
    persist(state);
    drain();
    finishIfDone(state);
    return;
  }

  // failed
  const error = attrs.error ?? "generation failed";
  updateJob(state, jobId, { status: "failed", error });
  state.batch.failedJobs += 1;
  state.batch.updatedAt = now();
  releaseSlot(job.userId);
  emit(state.batch, "avatar_failed", jobToMap(job));
  emit(state.batch, "batch_progress", progressPayload(state));
  failWaitingChildren(state, job.id, "parent generation failed");
  maybeNotifyTier(state, job);
  persist(state);
  drain();
  finishIfDone(state);
}

/** Activates waiting children of a completed parent, feeding the parent image. */
function activateChildren(state: BatchState, parent: AvatarJob, imageUrl: string): void {
  const children = [...state.jobs.values()].filter(
    (j) => j.status === "waiting" && j.parentJobId === parent.id,
  );
  const activated: AvatarJob[] = [];
  for (const child of children) {
    updateJob(state, child.id, { status: "pending", referenceImage: imageUrl });
    emit(state.batch, "avatar_queued", jobToMap(child));
    activated.push(child);
  }
  if (activated.length > 0) enqueue(state, activated);
}

function failWaitingChildren(state: BatchState, parentJobId: string, error: string): void {
  const children = [...state.jobs.values()].filter(
    (j) => j.status === "waiting" && j.parentJobId === parentJobId,
  );
  for (const child of children) {
    updateJob(state, child.id, { status: "failed", error });
    state.batch.failedJobs += 1;
    state.batch.updatedAt = now();
    emit(state.batch, "avatar_failed", jobToMap(child));
    emit(state.batch, "batch_progress", progressPayload(state));
  }
}

function maybeNotifyTier(state: BatchState, job: AvatarJob): void {
  if (job.kind !== "edit") return;
  const tier = job.styleTier ?? 1;
  if (state.notifiedTiers.has(tier)) return;
  const tierJobs = [...state.jobs.values()].filter(
    (j) => j.kind === "edit" && (j.styleTier ?? 1) === tier,
  );
  if (tierJobs.length > 0 && tierJobs.every((j) => ["completed", "failed", "cancelled"].includes(j.status))) {
    state.notifiedTiers.add(tier);
    const payload = {
      ...batchToMap(state.batch),
      tier,
      tierJobs: tierJobs.map(jobToMap),
    };
    emit(state.batch, "collection_tier_completed", payload);
    deliverWebhook(state.batch, "collection_tier_completed", payload);
  }
}

function finishIfDone(state: BatchState): void {
  if (state.cancelled) return;
  if (!batchFinished(state.batch)) return;
  const failed = state.batch.failedJobs >= state.batch.totalJobs && state.batch.totalJobs > 0;
  state.batch.status = failed ? "failed" : "completed";
  state.batch.updatedAt = now();
  persist(state);
  emitTerminal(state, failed ? "batch_failed" : "batch_completed");
}

// ---- public engine API ----

export interface JobSpec {
  prompt: string;
  model?: string | null;
  kind?: JobKind;
  referenceImage?: string | null;
  parentRef?: string; // local spec ref linking an edit to its base spec
  ref?: string; // this spec's local ref (so children can point at it)
  collectionId?: string | null;
  styleId?: string | null;
  styleTier?: number | null;
  gachaTier?: string | null;
}

export interface StartBatchResult {
  ok: true;
  batch: Batch;
}

/**
 * Creates a multi-job batch and starts orchestration (Batches.create_batch/3).
 * Specs may declare parent/child links via `ref`/`parentRef`: a child starts
 * `waiting` and activates when its parent base job completes. Jobs with no
 * parent start `pending` and are scheduled immediately.
 */
export function startBatch(
  userId: string,
  specs: JobSpec[],
  opts: { webhookUrl?: string | null } = {},
): StartBatchResult {
  const batchId = genId("batch");
  const ts = now();
  const batch: Batch = {
    id: batchId,
    userId,
    status: "running",
    totalJobs: specs.length,
    completedJobs: 0,
    failedJobs: 0,
    cancelledJobs: 0,
    webhookUrl: opts.webhookUrl ?? null,
    createdAt: ts,
    updatedAt: ts,
  };

  const jobs = new Map<string, AvatarJob>();
  const refToId = new Map<string, string>();

  // First pass: mint job ids and resolve local refs.
  const minted = specs.map((spec) => {
    const id = genId("job");
    if (spec.ref) refToId.set(spec.ref, id);
    return { id, spec };
  });

  for (const { id, spec } of minted) {
    const parentJobId = spec.parentRef ? (refToId.get(spec.parentRef) ?? null) : null;
    const status: JobStatus = parentJobId ? "waiting" : "pending";
    jobs.set(id, {
      id,
      batchId,
      userId,
      status,
      kind: spec.kind ?? (parentJobId ? "edit" : "base"),
      prompt: spec.prompt,
      model: spec.model ?? null,
      referenceImage: spec.referenceImage ?? null,
      imageUrl: null,
      error: null,
      parentJobId,
      collectionId: spec.collectionId ?? null,
      styleId: spec.styleId ?? null,
      styleTier: spec.styleTier ?? null,
      gachaTier: spec.gachaTier ?? null,
      attempts: 0,
      createdAt: ts,
      updatedAt: ts,
    });
  }

  const state: BatchState = { batch, jobs, notifiedTiers: new Set(), cancelled: false };
  batches.set(batchId, state);

  persist(state);
  emit(batch, "batch_started", batchToMap(batch));

  // Schedule all initially-pending jobs.
  const pending = [...jobs.values()].filter((j) => j.status === "pending");
  enqueue(state, pending);

  return { ok: true, batch };
}

export function getBatch(batchId: string): Batch | undefined {
  return batches.get(batchId)?.batch;
}

export function listJobs(batchId: string): AvatarJob[] {
  const state = batches.get(batchId);
  return state ? [...state.jobs.values()] : [];
}

/** Batch + jobs + collection metrics payload (Batches.batch_progress_payload/1). */
export function batchDetail(batchId: string): Record<string, unknown> | null {
  const state = batches.get(batchId);
  if (!state) return null;
  return { ...progressPayload(state), jobs: [...state.jobs.values()].map(jobToMap) };
}

/** Cancels a batch: drop pending/waiting jobs, leave running ones (Orchestrator.cancel). */
export function cancelBatch(batchId: string, userId: string): { ok: boolean; error?: string } {
  const state = batches.get(batchId);
  if (!state) return { ok: false, error: "not_found" };
  if (state.batch.userId !== userId) return { ok: false, error: "forbidden" };

  state.cancelled = true;
  // Remove still-queued entries for this batch up front.
  for (let i = queue.length - 1; i >= 0; i--) {
    if (queue[i].batchId === batchId) queue.splice(i, 1);
  }
  for (const job of state.jobs.values()) {
    if (job.status === "pending" || job.status === "waiting") {
      updateJob(state, job.id, { status: "cancelled" });
      state.batch.cancelledJobs += 1;
    }
    // dispatched/running jobs are left to finish; terminal jobs untouched.
  }
  state.batch.status = "cancelled";
  state.batch.updatedAt = now();
  persist(state);
  emitTerminal(state, "batch_cancelled");
  return { ok: true };
}

// ---- crash recovery (Batches.Recovery + recover_active_batches) ----

/**
 * One-shot startup recovery for persisted orchestration state.
 * Port of `Batches.recover_active_batches/0` + `Batches.Recovery`.
 *
 * Rehydrates persisted batches into memory and, for each that still has work:
 *   - restores concurrency-slot accounting for jobs that were in-flight
 *     (dispatched/running) when the process died,
 *   - re-activates recoverable children (waiting jobs whose parent already
 *     completed with an image inherit that image and become pending),
 *   - re-enqueues pending jobs so the scheduler dispatches them,
 *   - finalizes batches whose jobs are already all terminal,
 *   - skips batches already live in memory.
 *
 * NOTE: in-flight (dispatched/running) jobs from the dead process are re-queued
 * for a fresh run rather than resumed mid-call — the generation HTTP call did
 * not survive the restart. This matches the Elixir recovery's effect (the Cloud
 * Task was the durable unit there; here the durable unit is the job record).
 */
export async function recoverActiveBatches(): Promise<{ recovered: number; finalized: number; skipped: number }> {
  const records = await loadAllRecords();
  let recovered = 0;
  let finalized = 0;
  let skipped = 0;

  for (const record of records) {
    const { batch } = record;
    // Skip batches already live in memory or already terminal at the batch level.
    if (batches.has(batch.id)) {
      skipped++;
      continue;
    }
    if (batch.status === "completed" || batch.status === "failed" || batch.status === "cancelled") {
      // Keep a read-only projection available for GET, but no orchestration.
      const jobsMap = new Map(record.jobs.map((j) => [j.id, j]));
      batches.set(batch.id, { batch, jobs: jobsMap, notifiedTiers: new Set(), cancelled: batch.status === "cancelled" });
      skipped++;
      continue;
    }

    const jobsMap = new Map(record.jobs.map((j) => [j.id, j]));
    const state: BatchState = { batch, jobs: jobsMap, notifiedTiers: new Set(), cancelled: false };
    batches.set(batch.id, state);

    if (record.jobs.length === 0) {
      skipped++;
      continue;
    }

    const allTerminal = record.jobs.every((j) =>
      ["completed", "failed", "cancelled"].includes(j.status),
    );
    if (allTerminal) {
      // Reconcile counts from the job projection and finalize.
      state.batch.completedJobs = record.jobs.filter((j) => j.status === "completed").length;
      state.batch.failedJobs = record.jobs.filter((j) => j.status === "failed").length;
      state.batch.cancelledJobs = record.jobs.filter((j) => j.status === "cancelled").length;
      const failed = state.batch.failedJobs >= state.batch.totalJobs && state.batch.totalJobs > 0;
      state.batch.status = failed ? "failed" : "completed";
      state.batch.updatedAt = now();
      persist(state);
      emitTerminal(state, failed ? "batch_failed" : "batch_completed");
      finalized++;
      continue;
    }

    // Re-activate recoverable children: a waiting job whose parent already
    // completed with an image inherits that image and becomes pending.
    const completedById = new Map(
      record.jobs
        .filter((j) => j.status === "completed" && j.imageUrl && j.imageUrl.trim() !== "")
        .map((j) => [j.id, j.imageUrl as string]),
    );
    for (const job of state.jobs.values()) {
      if (job.status === "waiting" && job.parentJobId && completedById.has(job.parentJobId)) {
        updateJob(state, job.id, { status: "pending", referenceImage: completedById.get(job.parentJobId)! });
      }
    }

    // Any job that was mid-flight when we died is reset to pending for a re-run
    // (its slot never carried over). Counts for completed/failed are preserved.
    for (const job of state.jobs.values()) {
      if (job.status === "dispatched" || job.status === "running") {
        updateJob(state, job.id, { status: "pending" });
      }
    }

    state.batch.status = "running";
    state.batch.updatedAt = now();
    persist(state);
    emit(state.batch, "batch_started", batchToMap(state.batch));

    const pending = [...state.jobs.values()].filter((j) => j.status === "pending");
    enqueue(state, pending);
    recovered++;
  }

  return { recovered, finalized, skipped };
}

/** Test/dev helper: clears all in-memory orchestration state. */
export function resetEngine(): void {
  batches.clear();
  queue.length = 0;
  globalInFlight = 0;
  perUserInFlight.clear();
}

/** Concurrency snapshot (Scheduler.stats/0) — for tests/observability. */
export function schedulerStats(): { global: number; queued: number; perUser: Record<string, number> } {
  return { global: globalInFlight, queued: queue.length, perUser: Object.fromEntries(perUserInFlight) };
}

export { batchProgress };

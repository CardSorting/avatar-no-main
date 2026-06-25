import crypto from "node:crypto";
import {
  executeBatchJobGeneration,
  activateChildJobPatch,
  rehydrateJobReference,
  validateJobSpecsForBatch,
} from "../../generation/avatar-generation-gateway";
import { jobToMap, toPublicBatchView } from "../../generation/job-views";
import { coerceJobGenerationFields, type GenerationMode } from "../../gacha/generation-spec";
import { storeAvatarImage } from "../../generation/image-storage";
import { broadcast, topics } from "../../events/bus";
import { deliverWebhook } from "./webhook";
import { persistRecord, loadAllRecords } from "./store";
import { upgradeLegacyCdnUrl } from "../../generation/image-storage";
import { getCollectibleByBatchId, finalize, releaseCollectible } from "../../gacha/registry";
import { getShareIdByBatchId } from "../../studio/registry";
import { finalizeStudioMint, failStudioMint } from "../../studio/mint-lifecycle";
import { refundCredits } from "../../credits";
import { flushStores } from "../../store";
import { getDb } from "../../firestore/admin";
import {
  type AvatarJob,
  type Batch,
  type JobStatus,
  type JobKind,
  batchFinished,
  batchProgress,
  batchLimits,
} from "./model";

/**
 * In-process multi-job batch orchestration engine.
 * Faithful port of legacy Elixir batches/{orchestrator,scheduler,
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

// Preserve batches Map across Next.js hot-reloads in development
const globalForBatches = globalThis as unknown as {
  orchestrationBatchesMap?: Map<string, BatchState>;
};

const batches = globalForBatches.orchestrationBatchesMap ?? new Map<string, BatchState>();

if (process.env.NODE_ENV !== "production") {
  globalForBatches.orchestrationBatchesMap = batches;
}

// ---- global scheduler state ----
let globalInFlight = 0;
const perUserInFlight = new Map<string, number>();
// Pending dispatch queue: ordered job refs awaiting a concurrency slot (used in file mode).
const queue: Array<{ batchId: string; jobId: string; userId: string }> = [];

const workerId = crypto.randomUUID();

export interface QueueEntry {
  jobId: string;
  batchId: string;
  userId: string;
  status: "pending" | "dispatched";
  createdAt: string;
  startedAt: string | null;
  workerId: string | null;
}

function isFirestore(): boolean {
  return process.env.STORE_BACKEND === "firestore";
}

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

/** Dual-publish orchestrator + legacy generation_* aliases for one consumer contract. */
function emitGeneration(batch: Batch, orchestratorEvent: string, legacyEvent: string, payload: Record<string, unknown>): void {
  emit(batch, orchestratorEvent, payload);
  if (orchestratorEvent !== legacyEvent) {
    emit(batch, legacyEvent, payload);
  }
}

function primaryCompletedJob(state: BatchState): AvatarJob | undefined {
  const completed = [...state.jobs.values()].filter(
    (j) => j.status === "completed" && j.imageUrl && j.imageUrl.trim() !== "",
  );
  if (completed.length === 0) return undefined;
  return completed.reduce((best, job) => {
    const bestTier = best.styleTier ?? (best.kind === "edit" ? 1 : 0);
    const jobTier = job.styleTier ?? (job.kind === "edit" ? 1 : 0);
    if (jobTier !== bestTier) return jobTier > bestTier ? job : best;
    const bestAt = best.updatedAt ?? "";
    const jobAt = job.updatedAt ?? "";
    return jobAt >= bestAt ? job : best;
  });
}

function progressPayload(state: BatchState): Record<string, unknown> {
  const map = toPublicBatchView(state.batch);
  const metrics = collectionMetrics(state);
  const jobs = [...state.jobs.values()].map(jobToMap);
  const base = metrics ? { ...map, collection: metrics, jobs } : { ...map, jobs };
  const primary = primaryCompletedJob(state);
  if (primary?.imageUrl) {
    return { ...base, imageUrl: primary.imageUrl, error: primary.error ?? null };
  }
  const failed = [...state.jobs.values()].find((j) => j.status === "failed" && j.error);
  if (failed?.error) {
    return { ...base, error: failed.error };
  }
  return base;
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

async function enqueue(state: BatchState, jobs: AvatarJob[]): Promise<void> {
  if (isFirestore()) {
    try {
      const db = await getDb();
      const b = db.batch();
      for (const job of jobs) {
        const ref = db.collection("orchestration_queue").doc(job.id);
        b.set(ref, {
          jobId: job.id,
          batchId: job.batchId,
          userId: job.userId,
          status: "pending",
          createdAt: new Date().toISOString(),
          startedAt: null,
          workerId: null
        } satisfies QueueEntry);
      }
      await b.commit();
    } catch (e) {
      console.error("[scheduler] enqueue failed:", e);
    }
    void drain();
    return;
  }

  // File/in-memory mode:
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

async function claimNextJob(): Promise<{ batchId: string; jobId: string; userId: string } | null> {
  const db = await getDb();

  return db.runTransaction(async (transaction) => {
    const limits = batchLimits();

    // 1. Release active leases that have timed out (> 2 minutes old)
    const timeoutThreshold = new Date(Date.now() - 2 * 60 * 1000).toISOString();
    const timedOutQuery = db.collection("orchestration_queue")
      .where("status", "==", "dispatched")
      .where("startedAt", "<", timeoutThreshold);
    const timedOutSnap = await transaction.get(timedOutQuery);
    for (const doc of timedOutSnap.docs) {
      transaction.update(doc.ref, {
        status: "pending",
        startedAt: null,
        workerId: null
      });
    }

    // 2. Fetch all active (dispatched) jobs in the queue
    const activeQuery = db.collection("orchestration_queue").where("status", "==", "dispatched");
    const activeSnap = await transaction.get(activeQuery);

    const userInFlight = new Map<string, number>();
    let totalInFlight = 0;

    for (const doc of activeSnap.docs) {
      const isTimedOut = timedOutSnap.docs.some(td => td.id === doc.id);
      if (isTimedOut) continue;

      const data = doc.data() as QueueEntry;
      userInFlight.set(data.userId, (userInFlight.get(data.userId) ?? 0) + 1);
      totalInFlight++;
    }

    if (totalInFlight >= limits.maxGlobalConcurrency) {
      return null;
    }

    // 3. Fetch oldest pending jobs
    const pendingQuery = db.collection("orchestration_queue")
      .where("status", "==", "pending")
      .orderBy("createdAt", "asc")
      .limit(50);
    const pendingSnap = await transaction.get(pendingQuery);

    for (const doc of pendingSnap.docs) {
      const data = doc.data() as QueueEntry;
      const userCount = userInFlight.get(data.userId) ?? 0;
      if (userCount >= limits.maxPerUserConcurrency) {
        continue;
      }

      transaction.update(doc.ref, {
        status: "dispatched",
        startedAt: new Date().toISOString(),
        workerId
      });

      return {
        batchId: data.batchId,
        jobId: data.jobId,
        userId: data.userId
      };
    }

    return null;
  });
}

async function ensureBatchLoaded(batchId: string): Promise<void> {
  if (batches.has(batchId)) return;
  const records = await loadAllRecords();
  const record = records.find((r) => r.batch.id === batchId);
  if (record) {
    const jobsMap = new Map(record.jobs.map((j) => [j.id, j]));
    batches.set(batchId, {
      batch: record.batch,
      jobs: jobsMap,
      notifiedTiers: new Set(),
      cancelled: record.batch.status === "cancelled"
    });
  }
}

/** Drains the pending queue, dispatching jobs while concurrency slots allow. */
export async function drain(): Promise<void> {
  if (isFirestore()) {
    while (true) {
      try {
        const claim = await claimNextJob();
        if (!claim) break;

        await ensureBatchLoaded(claim.batchId);
        const state = batches.get(claim.batchId);
        const job = state?.jobs.get(claim.jobId);
        if (state && job) {
          void dispatch(state, job);
        }
      } catch (e) {
        console.error("[scheduler] claim/dispatch failed:", e);
        break;
      }
    }
    return;
  }

  // File/in-memory mode:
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
  const hydrated = rehydrateJobReference(job);
  if (hydrated !== job) updateJob(state, job.id, hydrated);

  const current = state.jobs.get(job.id);
  if (!current) return;

  updateJob(state, current.id, { status: "dispatched" });
  report(state.batch.id, current.id, "started", {});

  const requestId = `${state.batch.id}_${current.id}`;
  try {
    const gen = await executeBatchJobGeneration(state, current, requestId);
    if (!gen.ok) {
      report(state.batch.id, current.id, "failed", { error: gen.error });
      return;
    }
    const stored = await storeAvatarImage(gen.imageUrl, current.userId, requestId);
    if (!stored.ok) {
      report(state.batch.id, current.id, "failed", { error: stored.error });
      return;
    }
    report(state.batch.id, current.id, "completed", { imageUrl: stored.url });
  } catch (e) {
    report(state.batch.id, current.id, "failed", { error: String(e) });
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
  if (state.cancelled) return;
  // Idempotent: ignore duplicate/late terminal callbacks.
  if (job.status === "completed" || job.status === "failed" || job.status === "cancelled") return;

  if (event === "started") {
    updateJob(state, jobId, { status: "running" });
    const payload = jobToMap(job);
    emitGeneration(state.batch, "avatar_started", "generation_started", payload);
    persist(state);
    return;
  }

  // Completed or failed terminal callbacks
  if (isFirestore()) {
    getDb().then(db => db.collection("orchestration_queue").doc(jobId).delete().catch(() => {}));
  }

  if (event === "completed") {
    const imageUrl = attrs.imageUrl ?? null;
    updateJob(state, jobId, { status: "completed", imageUrl });
    state.batch.completedJobs += 1;
    state.batch.updatedAt = now();
    releaseSlot(job.userId);
    emitGeneration(state.batch, "avatar_completed", "generation_completed", jobToMap(job));
    emit(state.batch, "batch_progress", progressPayload(state));
    if (imageUrl && imageUrl.trim() !== "") activateChildren(state, job, imageUrl);
    else failWaitingChildren(state, job.id, "parent generation completed without an image");
    maybeNotifyTier(state, job);
    persist(state);
    void drain();
    finishIfDone(state);
    return;
  }

  // failed
  const error = attrs.error ?? "generation failed";
  updateJob(state, jobId, { status: "failed", error });
  state.batch.failedJobs += 1;
  state.batch.updatedAt = now();
  releaseSlot(job.userId);
  emitGeneration(state.batch, "avatar_failed", "generation_failed", jobToMap(job));
  emit(state.batch, "batch_progress", progressPayload(state));
  failWaitingChildren(state, job.id, "parent generation failed");
  maybeNotifyTier(state, job);
  persist(state);
  void drain();
  finishIfDone(state);
}

/** Activates waiting children of a completed parent, feeding the parent image. */
function activateChildren(state: BatchState, parent: AvatarJob, imageUrl: string): void {
  const children = [...state.jobs.values()].filter(
    (j) => j.status === "waiting" && j.parentJobId === parent.id,
  );
  const activated: AvatarJob[] = [];
  for (const child of children) {
    updateJob(state, child.id, activateChildJobPatch(imageUrl));
    emit(state.batch, "avatar_queued", jobToMap(child));
    activated.push(child);
  }
  if (activated.length > 0) void enqueue(state, activated);
}

function failWaitingChildren(state: BatchState, parentJobId: string, error: string): void {
  const children = [...state.jobs.values()].filter(
    (j) => j.status === "waiting" && j.parentJobId === parentJobId,
  );
  for (const child of children) {
    updateJob(state, child.id, { status: "failed", error });
    state.batch.failedJobs += 1;
    state.batch.updatedAt = now();
    emitGeneration(state.batch, "avatar_failed", "generation_failed", jobToMap(child));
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
      ...toPublicBatchView(state.batch),
      tier,
      tierJobs: tierJobs.map(jobToMap),
    };
    emit(state.batch, "collection_tier_completed", payload);
    deliverWebhook(state.batch, "collection_tier_completed", payload);
  }
}

async function handleBatchTerminalEffect(batch: Batch): Promise<void> {
  const studioShareId = getShareIdByBatchId(batch.id);
  if (studioShareId) {
    const state = batches.get(batch.id);
    const jobs = state ? Array.from(state.jobs.values()) : [];
    const job =
      jobs.find((j) => j.status === "completed") ?? jobs[0];

    if (job?.status === "completed") {
      const imageUrl = upgradeLegacyCdnUrl(job.imageUrl ?? null);
      finalizeStudioMint(batch.id, imageUrl);
    } else {
      failStudioMint(batch.id);
      if (batch.creditCost && batch.creditCost > 0) {
        refundCredits(batch.userId, batch.creditCost, batch.pullId ?? batch.id);
      }
    }
    void flushStores();
    return;
  }

  const collectible = getCollectibleByBatchId(batch.id);
  if (!collectible) return;

  const state = batches.get(batch.id);
  if (!state) return;

  const jobs = Array.from(state.jobs.values());
  const job =
    primaryCompletedJob(state) ??
    jobs.find((j) => j.status === "completed") ??
    jobs[0];

  if (job && job.status === "completed") {
    const imageUrl = upgradeLegacyCdnUrl(job.imageUrl ?? null);
    finalize(batch.id, imageUrl);
  } else {
    releaseCollectible(collectible.collectibleId);
    if (batch.creditCost && batch.creditCost > 0) {
      refundCredits(batch.userId, batch.creditCost, batch.pullId ?? batch.id);
    }
  }
  void flushStores();
}

function finishIfDone(state: BatchState): void {
  if (state.cancelled) return;
  if (!batchFinished(state.batch)) return;
  const failed = state.batch.failedJobs >= state.batch.totalJobs && state.batch.totalJobs > 0;
  state.batch.status = failed ? "failed" : "completed";
  state.batch.updatedAt = now();
  persist(state);
  emitTerminal(state, failed ? "batch_failed" : "batch_completed");

  // Trigger terminal effect for forge pulls
  void handleBatchTerminalEffect(state.batch);
}

// ---- public engine API ----

export interface JobSpec {
  prompt: string;
  model?: string | null;
  kind?: JobKind;
  referenceImage?: string | null;
  generationMode?: GenerationMode | null;
  characterId?: string | null;
  variationId?: string | null;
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

export interface StartBatchOpts {
  webhookUrl?: string | null;
  creditCost?: number;
  pullId?: string;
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
  opts: StartBatchOpts = {},
): StartBatchResult | { ok: false; error: string } {
  const specError = validateJobSpecsForBatch(
    specs.map((s) => ({
      prompt: s.prompt,
      referenceImage: s.referenceImage,
      generationMode: s.generationMode,
    })),
  );
  if (specError) return { ok: false, error: specError };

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
    creditCost: opts.creditCost,
    pullId: opts.pullId,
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
    const gen = coerceJobGenerationFields({
      prompt: spec.prompt,
      referenceImage: spec.referenceImage,
      generationMode: spec.generationMode,
    });
    jobs.set(id, {
      id,
      batchId,
      userId,
      status,
      kind: spec.kind ?? (parentJobId ? "edit" : "base"),
      prompt: gen.prompt,
      model: spec.model ?? null,
      referenceImage: gen.referenceImage,
      generationMode: gen.generationMode,
      characterId: spec.characterId ?? null,
      variationId: spec.variationId ?? null,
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
  emit(batch, "batch_started", toPublicBatchView(batch));

  // Schedule all initially-pending jobs.
  const pending = [...jobs.values()].filter((j) => j.status === "pending");
  void enqueue(state, pending);

  return { ok: true, batch };
}

export function getBatch(batchId: string): Batch | undefined {
  return batches.get(batchId)?.batch;
}

/**
 * @internal Orchestrator-only job list — may include reference bytes. Use listPublicJobs in routes/UI.
 */
export function listJobs(batchId: string): AvatarJob[] {
  const state = batches.get(batchId);
  return state ? [...state.jobs.values()] : [];
}

/** Client-safe job list — reference bytes never included. Prefer over listJobs in routes/UI. */
export function listPublicJobs(batchId: string): Record<string, unknown>[] {
  return listJobs(batchId).map(jobToMap);
}

async function calculateEstimatedWaitTime(state: BatchState): Promise<number> {
  if (batchFinished(state.batch) || state.batch.status === "cancelled") {
    return 0;
  }

  const firstPendingJob = [...state.jobs.values()].find(
    (j) => j.status === "pending" || j.status === "waiting"
  );

  if (!firstPendingJob) {
    const hasRunning = [...state.jobs.values()].some(
      (j) => j.status === "running" || j.status === "dispatched"
    );
    return hasRunning ? 5 : 0;
  }

  const limits = batchLimits();
  const C = limits.maxGlobalConcurrency;
  const UC = limits.maxPerUserConcurrency;

  if (isFirestore()) {
    try {
      const db = await getDb();
      
      const jobDoc = await db.collection("orchestration_queue").doc(firstPendingJob.id).get();
      if (!jobDoc.exists) return 5;
      const jobData = jobDoc.data() as QueueEntry;
      const jobCreatedAt = jobData.createdAt;

      const globalAheadSnap = await db.collection("orchestration_queue")
        .where("status", "==", "pending")
        .where("createdAt", "<", jobCreatedAt)
        .count()
        .get();
      const N_pending_ahead = globalAheadSnap.data().count;

      const userAheadSnap = await db.collection("orchestration_queue")
        .where("userId", "==", firstPendingJob.userId)
        .where("status", "==", "pending")
        .where("createdAt", "<", jobCreatedAt)
        .count()
        .get();
      const M_pending_ahead_for_user = userAheadSnap.data().count;

      const activeGlobalSnap = await db.collection("orchestration_queue")
        .where("status", "==", "dispatched")
        .count()
        .get();
      const activeGlobal = activeGlobalSnap.data().count;

      const activeUserSnap = await db.collection("orchestration_queue")
        .where("userId", "==", firstPendingJob.userId)
        .where("status", "==", "dispatched")
        .count()
        .get();
      const activeUser = activeUserSnap.data().count;

      const N = N_pending_ahead + activeGlobal;
      const M = M_pending_ahead_for_user + activeUser;

      const globalEstimate = 5 * (1 + Math.floor(N / C));
      const userEstimate = 5 * (1 + Math.floor(M / UC));
      return Math.max(globalEstimate, userEstimate);
    } catch (e) {
      console.error("[scheduler] failed to calculate estimated wait time:", e);
      return 5;
    }
  }

  // File/in-memory mode:
  const idx = queue.findIndex((entry) => entry.jobId === firstPendingJob.id);
  if (idx === -1) return 5;

  const N = idx + globalInFlight;
  let userAhead = 0;
  for (let i = 0; i < idx; i++) {
    if (queue[i].userId === firstPendingJob.userId) {
      userAhead++;
    }
  }
  const M = userAhead + (perUserInFlight.get(firstPendingJob.userId) ?? 0);

  const globalEstimate = 5 * (1 + Math.floor(N / C));
  const userEstimate = 5 * (1 + Math.floor(M / UC));
  return Math.max(globalEstimate, userEstimate);
}

/** Batch + jobs + collection metrics payload (Batches.batch_progress_payload/1). */
export async function batchDetail(batchId: string): Promise<Record<string, unknown> | null> {
  const state = batches.get(batchId);
  if (!state) return null;
  const estimatedWaitTime = await calculateEstimatedWaitTime(state);
  return {
    ...progressPayload(state),
    estimatedWaitTime,
  };
}

/** Cancels a batch: drop pending/waiting jobs, leave running ones (Orchestrator.cancel). */
export function cancelBatch(batchId: string, userId: string): { ok: boolean; error?: string } {
  const state = batches.get(batchId);
  if (!state) return { ok: false, error: "not_found" };
  if (state.batch.userId !== userId) return { ok: false, error: "forbidden" };

  state.cancelled = true;

  if (isFirestore()) {
    getDb().then(async db => {
      const snap = await db.collection("orchestration_queue").where("batchId", "==", batchId).get();
      const b = db.batch();
      for (const doc of snap.docs) {
        b.delete(doc.ref);
      }
      await b.commit();
    }).catch(() => {});
  }

  // Remove still-queued entries for this batch up front (file mode).
  for (let i = queue.length - 1; i >= 0; i--) {
    if (queue[i].batchId === batchId) queue.splice(i, 1);
  }
  for (const job of state.jobs.values()) {
    if (job.status === "pending" || job.status === "waiting") {
      updateJob(state, job.id, { status: "cancelled" });
      state.batch.cancelledJobs += 1;
    }
  }
  state.batch.status = "cancelled";
  state.batch.updatedAt = now();
  persist(state);
  emitTerminal(state, "batch_cancelled");

  // Trigger terminal effect for cancel
  void handleBatchTerminalEffect(state.batch);

  return { ok: true };
}

// ---- crash recovery (Batches.Recovery + recover_active_batches) ----

/**
 * One-shot startup recovery for persisted orchestration state.
 * Port of `Batches.recover_active_batches/0` + `Batches.Recovery`.
 */
export async function recoverActiveBatches(): Promise<{ recovered: number; finalized: number; skipped: number }> {
  const records = await loadAllRecords();
  let recovered = 0;
  let finalized = 0;
  let skipped = 0;

  for (const record of records) {
    let recordChanged = false;
    for (const job of record.jobs) {
      const upgraded = upgradeLegacyCdnUrl(job.imageUrl);
      if (upgraded !== job.imageUrl) {
        job.imageUrl = upgraded;
        recordChanged = true;
      }
    }
    if (recordChanged) persistRecord(record);

    const { batch } = record;
    if (batches.has(batch.id)) {
      skipped++;
      continue;
    }
    if (batch.status === "completed" || batch.status === "failed" || batch.status === "cancelled") {
    const jobsMap = new Map(record.jobs.map((j) => [j.id, rehydrateJobReference(j)]));
    const state: BatchState = { batch, jobs: jobsMap, notifiedTiers: new Set(), cancelled: batch.status === "cancelled" };
      batches.set(batch.id, state);
      void handleBatchTerminalEffect(batch);
      skipped++;
      continue;
    }

    const jobsMap = new Map(record.jobs.map((j) => [j.id, rehydrateJobReference(j)]));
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
      state.batch.completedJobs = record.jobs.filter((j) => j.status === "completed").length;
      state.batch.failedJobs = record.jobs.filter((j) => j.status === "failed").length;
      state.batch.cancelledJobs = record.jobs.filter((j) => j.status === "cancelled").length;
      const failed = state.batch.failedJobs >= state.batch.totalJobs && state.batch.totalJobs > 0;
      state.batch.status = failed ? "failed" : "completed";
      state.batch.updatedAt = now();
      persist(state);
      emitTerminal(state, failed ? "batch_failed" : "batch_completed");
      void handleBatchTerminalEffect(state.batch);
      finalized++;
      continue;
    }

    const completedById = new Map(
      record.jobs
        .filter((j) => j.status === "completed" && j.imageUrl && j.imageUrl.trim() !== "")
        .map((j) => [j.id, j.imageUrl as string]),
    );
    for (const job of state.jobs.values()) {
      if (job.status === "waiting" && job.parentJobId && completedById.has(job.parentJobId)) {
        updateJob(state, job.id, activateChildJobPatch(completedById.get(job.parentJobId)!));
      }
    }

    for (const job of state.jobs.values()) {
      if (job.status === "dispatched" || job.status === "running") {
        updateJob(state, job.id, { status: "pending" });
      }
    }

    state.batch.status = "running";
    state.batch.updatedAt = now();
    persist(state);
    emit(state.batch, "batch_started", toPublicBatchView(state.batch));

    const pending = [...state.jobs.values()].filter((j) => j.status === "pending");
    void enqueue(state, pending);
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

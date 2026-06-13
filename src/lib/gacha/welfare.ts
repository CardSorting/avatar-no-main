import fs from "node:fs";
import path from "node:path";

/**
 * Per-user gacha welfare tracks.
 * Port of backend/lib/avatar_backend/gacha/{pity,spark,sr_floor}.ex.
 *
 *  - Pity   — soft pity (rising SSR/UR weight) + hard pity (guaranteed tier) +
 *             SR drought relief. Counters reset when the tier (or higher) drops.
 *  - Spark  — every featured pull earns a point; at threshold the next pull is
 *             guaranteed SSR+ (consumed on use).
 *  - SrFloor— every pull without SR+ earns a point; at threshold the next pull
 *             is guaranteed SR+ (consumed on use).
 *
 * Persistence mirrors the other stores: file-backed JSON in dev
 * (pity.json / spark.json / sr_floor.json under GACHA_DATA_DIR), with Firestore
 * doc write-through + cold-start hydration when STORE_BACKEND=firestore. The
 * in-memory map is authoritative per process (single-writer model, documented
 * in MIGRATION.md).
 */

const GACHA_DATA_DIR = process.env.GACHA_DATA_DIR || path.join(process.cwd(), "backend", "tmp", "gacha");

// ---- config (Pity/Spark/SrFloor @default_config) ----

const PITY_CONFIG = { hardSsr: 90, hardUr: 200, softSsrStart: 75, softUrStart: 180 };
const DROUGHT_CONFIG = { threshold: 20, srMultiplier: 2.5, ssrMultiplier: 1.3 };
const SPARK_CONFIG = { threshold: 10, guaranteeTier: "ssr" as const };
const SR_FLOOR_CONFIG = { threshold: 10, guaranteeTier: "sr" as const };

// ---- state types ----

export interface PityState {
  pullsSinceSsr: number;
  pullsSinceUr: number;
  pullsSinceSr: number;
  totalPulls: number;
}
interface PointsState {
  points: number;
  totalPulls: number;
  totalTriggers: number;
}

const emptyPity = (): PityState => ({ pullsSinceSsr: 0, pullsSinceUr: 0, pullsSinceSr: 0, totalPulls: 0 });
const emptyPoints = (): PointsState => ({ points: 0, totalPulls: 0, totalTriggers: 0 });

type Track = "pity" | "spark" | "sr_floor";

interface TrackStore<T> {
  users: Map<string, T>;
  loaded: boolean;
}

const stores: { pity: TrackStore<PityState>; spark: TrackStore<PointsState>; sr_floor: TrackStore<PointsState> } = {
  pity: { users: new Map(), loaded: false },
  spark: { users: new Map(), loaded: false },
  sr_floor: { users: new Map(), loaded: false },
};

function fileFor(track: Track): string {
  return path.join(GACHA_DATA_DIR, `${track}.json`);
}

function loadTrack<T>(track: Track, store: TrackStore<T>, parse: (raw: Record<string, unknown>) => T): void {
  if (store.loaded) return;
  // Firestore hydration happens via ensureWelfareHydrated(); this is the file path.
  if (process.env.STORE_BACKEND !== "firestore") {
    try {
      const p = fileFor(track);
      if (fs.existsSync(p)) {
        const json = JSON.parse(fs.readFileSync(p, "utf8")) as { users?: Record<string, Record<string, unknown>> };
        for (const [uid, raw] of Object.entries(json.users ?? {})) store.users.set(uid, parse(raw));
      }
    } catch {
      /* ignore corrupt file */
    }
  }
  store.loaded = true;
}

function persistTrack<T>(track: Track, store: TrackStore<T>): void {
  if (process.env.STORE_BACKEND === "firestore") return; // doc write-through below
  try {
    const p = fileFor(track);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    const users: Record<string, T> = {};
    for (const [uid, s] of store.users) users[uid] = s;
    fs.writeFileSync(p, JSON.stringify({ users }, null, 2));
  } catch {
    /* best-effort */
  }
}

// ---- Firestore write-through (welfare_<track> collections) ----

const welfarePending: Promise<void>[] = [];

function welfareStore(track: Track) {
  return import("../firestore/doc-store").then((m) =>
    m.docStore<{ uid: string; state: unknown }>(`welfare_${track}`),
  );
}

function writeThrough<T>(track: Track, uid: string, state: T): void {
  if (process.env.STORE_BACKEND !== "firestore") return;
  welfarePending.push(
    (async () => {
      const s = await welfareStore(track);
      await s.put(uid, { uid, state });
    })().catch((e) => console.error(`[welfare] ${track} write-through failed for ${uid}:`, e)),
  );
}

export async function flushWelfare(): Promise<void> {
  const inflight = welfarePending.splice(0, welfarePending.length);
  await Promise.allSettled(inflight);
}

export async function ensureWelfareHydrated(): Promise<void> {
  if (process.env.STORE_BACKEND !== "firestore") return;
  if (stores.pity.loaded && stores.spark.loaded && stores.sr_floor.loaded) return;
  for (const track of ["pity", "spark", "sr_floor"] as const) {
    const docs = await (await welfareStore(track)).loadAll();
    const store = stores[track] as TrackStore<unknown>;
    for (const d of docs) if (d.uid && d.state) store.users.set(d.uid, d.state);
    store.loaded = true;
  }
}

// ---- normalization helpers ----

function intField(raw: Record<string, unknown>, key: string): number {
  const v = raw[key];
  return typeof v === "number" && Number.isInteger(v) && v >= 0 ? v : 0;
}
function parsePity(raw: Record<string, unknown>): PityState {
  return {
    pullsSinceSsr: intField(raw, "pullsSinceSsr"),
    pullsSinceUr: intField(raw, "pullsSinceUr"),
    pullsSinceSr: intField(raw, "pullsSinceSr"),
    totalPulls: intField(raw, "totalPulls"),
  };
}
function parsePoints(raw: Record<string, unknown>): PointsState {
  return { points: intField(raw, "points"), totalPulls: intField(raw, "totalPulls"), totalTriggers: intField(raw, "totalTriggers") };
}

function normTier(tier: string | null | undefined): string {
  return typeof tier === "string" ? tier.toLowerCase() : "r";
}

// ---- Pity (Gacha.Pity) ----

export function getPity(uid: string | null | undefined): PityState {
  if (!uid) return emptyPity();
  loadTrack("pity", stores.pity, parsePity);
  return stores.pity.users.get(uid) ?? emptyPity();
}

/** Pity.forced_tier/1 — "ur" | "ssr" | null when hard pity should force a tier. */
export function forcedTier(state: PityState): "ur" | "ssr" | null {
  if (state.pullsSinceUr + 1 >= PITY_CONFIG.hardUr) return "ur";
  if (state.pullsSinceSsr + 1 >= PITY_CONFIG.hardSsr) return "ssr";
  return null;
}

export function droughtActive(state: PityState): boolean {
  return state.pullsSinceSr >= DROUGHT_CONFIG.threshold;
}

function softMultiplier(state: PityState, tier: string): number {
  if (tier !== "ur" && tier !== "ssr") return 1.0;
  const [since, softStart, hardAt] =
    tier === "ur"
      ? [state.pullsSinceUr, PITY_CONFIG.softUrStart, PITY_CONFIG.hardUr]
      : [state.pullsSinceSsr, PITY_CONFIG.softSsrStart, PITY_CONFIG.hardSsr];
  if (since >= softStart && hardAt > softStart) {
    const progress = (since - softStart) / (hardAt - softStart);
    return 1.0 + progress * 4.0;
  }
  return 1.0;
}

function droughtMultiplier(state: PityState, tier: string): number {
  if (!droughtActive(state)) return 1.0;
  if (tier === "sr") return DROUGHT_CONFIG.srMultiplier;
  if (tier === "ssr") return DROUGHT_CONFIG.ssrMultiplier;
  if (tier === "ur") return 1.1;
  return 1.0;
}

/** Pity.weight_multiplier/2 — soft pity * drought relief. */
export function pityWeightMultiplier(state: PityState, tier: string): number {
  return softMultiplier(state, tier) * droughtMultiplier(state, tier);
}

function recordPity(uid: string, tier: string): void {
  loadTrack("pity", stores.pity, parsePity);
  const cur = stores.pity.users.get(uid) ?? emptyPity();
  const next: PityState = {
    totalPulls: cur.totalPulls + 1,
    pullsSinceSsr: ["ur", "ssr", "sr"].includes(tier) ? 0 : cur.pullsSinceSsr + 1,
    pullsSinceUr: tier === "ur" ? 0 : cur.pullsSinceUr + 1,
    pullsSinceSr: tier === "r" ? cur.pullsSinceSr + 1 : 0,
  };
  stores.pity.users.set(uid, next);
  persistTrack("pity", stores.pity);
  writeThrough("pity", uid, next);
}

// ---- points tracks (Spark / SrFloor share shape) ----

function getPoints(track: "spark" | "sr_floor", uid: string | null | undefined): PointsState {
  if (!uid) return emptyPoints();
  loadTrack(track, stores[track], parsePoints);
  return stores[track].users.get(uid) ?? emptyPoints();
}

function recordPoints(track: "spark" | "sr_floor", uid: string, tier: string): void {
  loadTrack(track, stores[track], parsePoints);
  const cfg = track === "spark" ? SPARK_CONFIG : SR_FLOOR_CONFIG;
  // Spark resets on SSR+, SrFloor resets on SR+.
  const resetTiers = track === "spark" ? ["ur", "ssr"] : ["ur", "ssr", "sr"];
  const cur = stores[track].users.get(uid) ?? emptyPoints();
  const guaranteeUsed = cur.points >= cfg.threshold;
  const next: PointsState = {
    totalPulls: cur.totalPulls + 1,
    points: guaranteeUsed || resetTiers.includes(tier) ? 0 : cur.points + 1,
    totalTriggers: guaranteeUsed ? cur.totalTriggers + 1 : cur.totalTriggers,
  };
  stores[track].users.set(uid, next);
  persistTrack(track, stores[track]);
  writeThrough(track, uid, next);
}

/** Spark.guarantee_active?/1 — points at threshold => force SSR+ this pull. */
export function sparkGuaranteeActive(uid: string | null | undefined): boolean {
  if (!uid) return false;
  return getPoints("spark", uid).points >= SPARK_CONFIG.threshold;
}

/** SrFloor.guarantee_active?/1 — points at threshold => force SR+ this pull. */
export function srFloorGuaranteeActive(uid: string | null | undefined): boolean {
  if (!uid) return false;
  return getPoints("sr_floor", uid).points >= SR_FLOOR_CONFIG.threshold;
}

/**
 * Records a completed pull across all three welfare tracks (Gacha drives
 * Pity/Spark/SrFloor.record_pull on every collected pull).
 */
export function recordWelfarePull(uid: string | null | undefined, tier: string): void {
  if (!uid) return;
  const t = normTier(tier);
  recordPity(uid, t);
  recordPoints("spark", uid, t);
  recordPoints("sr_floor", uid, t);
}

// ---- public summary (Pity/Spark/SrFloor.summary) ----

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

export function welfareSummary(uid: string | null | undefined) {
  const pity = getPity(uid);
  const spark = getPoints("spark", uid);
  const floor = getPoints("sr_floor", uid);
  const forced = forcedTier(pity);

  let nextHardPity: string;
  if (pity.pullsSinceUr + 1 >= PITY_CONFIG.hardUr) nextHardPity = "UR guaranteed on this pull";
  else if (pity.pullsSinceSsr + 1 >= PITY_CONFIG.hardSsr) nextHardPity = "SSR+ guaranteed on this pull";
  else if (pity.pullsSinceUr >= PITY_CONFIG.softUrStart) nextHardPity = "UR soft pity active";
  else if (pity.pullsSinceSsr >= PITY_CONFIG.softSsrStart) nextHardPity = "SSR soft pity active";
  else
    nextHardPity = `SSR+ in ${PITY_CONFIG.hardSsr - pity.pullsSinceSsr} pulls \u00b7 UR in ${
      PITY_CONFIG.hardUr - pity.pullsSinceUr
    } pulls`;

  return {
    pity: {
      pullsSinceSsr: pity.pullsSinceSsr,
      pullsSinceUr: pity.pullsSinceUr,
      pullsSinceSr: pity.pullsSinceSr,
      totalPulls: pity.totalPulls,
      hardSsrAt: PITY_CONFIG.hardSsr,
      hardUrAt: PITY_CONFIG.hardUr,
      softSsrStartsAt: PITY_CONFIG.softSsrStart,
      softUrStartsAt: PITY_CONFIG.softUrStart,
      nextHardPity,
      ssrProgressPercent: round1(Math.min((pity.pullsSinceSsr / PITY_CONFIG.hardSsr) * 100, 100)),
      urProgressPercent: round1(Math.min((pity.pullsSinceUr / PITY_CONFIG.hardUr) * 100, 100)),
      droughtThreshold: DROUGHT_CONFIG.threshold,
      droughtActive: droughtActive(pity),
      droughtPullsRemaining: Math.max(DROUGHT_CONFIG.threshold - pity.pullsSinceSr, 0),
      forcedTier: forced,
    },
    spark: {
      points: spark.points,
      threshold: SPARK_CONFIG.threshold,
      pullsToSpark: Math.max(SPARK_CONFIG.threshold - spark.points, 0),
      guaranteeReady: spark.points >= SPARK_CONFIG.threshold,
      guaranteeTier: SPARK_CONFIG.guaranteeTier,
      totalSparkTriggers: spark.totalTriggers,
    },
    srFloor: {
      points: floor.points,
      threshold: SR_FLOOR_CONFIG.threshold,
      pullsToFloor: Math.max(SR_FLOOR_CONFIG.threshold - floor.points, 0),
      guaranteeReady: floor.points >= SR_FLOOR_CONFIG.threshold,
      guaranteeTier: SR_FLOOR_CONFIG.guaranteeTier,
      totalFloorTriggers: floor.totalTriggers,
    },
  };
}

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { GACHA_DATA_DIR } from "../config";
import { getPool, dbEnabled } from "../db/pool";
import { upgradeLegacyCdnUrl } from "../generation/image-storage";
import { templateId, parseTemplateId } from "./catalog";
import { consume, restore } from "./stock";

/**
 * Owned avatar instance ledger (the gacha inventory, not the credit ledger).
 * Port of legacy Elixir gacha/registry.ex.
 *
 * Each pull mints a unique instance ("inst_...") from a character's sealed
 * booster-case stock. Multiple users can own the same look. Characters stay in
 * the pool until their print run is exhausted. File-backed at registry.json
 * (same shape the Elixir app used) — production should move to Firestore.
 */

export type InstanceStatus = "pending" | "collected";

export interface InstanceEntry {
  collectibleId: string;
  characterId: string;
  variationId: string;
  templateId: string;
  ownerUid: string;
  batchId: string | null;
  status: InstanceStatus;
  displayName: string | null;
  characterName: string | null;
  variationName: string | null;
  gachaTier: string | null;
  imageUrl: string | null;
  claimedAt: string;
  collectedAt: string | null;
}

interface RegistryState {
  byCollectible: Map<string, InstanceEntry>;
  byBatch: Map<string, string>; // batchId -> collectibleId
  byCharacterBaseImage: Map<string, string>; // characterId -> imageUrl
}

let state: RegistryState | null = null;

function registryPath(): string {
  return path.join(GACHA_DATA_DIR, "registry.json");
}

function load(): RegistryState {
  const s: RegistryState = {
    byCollectible: new Map(),
    byBatch: new Map(),
    byCharacterBaseImage: new Map(),
  };
  const p = registryPath();
  if (!fs.existsSync(p)) return s;
  let migrated = false;
  try {
    const json = JSON.parse(fs.readFileSync(p, "utf8")) as { entries?: Array<Record<string, unknown>> };
    for (const raw of json.entries ?? []) {
      const e = deserialize(raw);
      const upgraded = upgradeLegacyCdnUrl(e.imageUrl);
      if (upgraded !== e.imageUrl) {
        e.imageUrl = upgraded;
        migrated = true;
      }
      s.byCollectible.set(e.collectibleId, e);
      if (e.batchId) s.byBatch.set(e.batchId, e.collectibleId);
      if (e.status === "collected" && e.imageUrl) {
        if (!s.byCharacterBaseImage.has(e.characterId)) {
          s.byCharacterBaseImage.set(e.characterId, e.imageUrl);
        }
      }
    }
  } catch {
    /* ignore corrupt file */
  }
  if (migrated) {
    try {
      fs.mkdirSync(path.dirname(p), { recursive: true });
      const entries = Array.from(s.byCollectible.values()).map(serialize);
      fs.writeFileSync(p, JSON.stringify({ entries }, null, 2));
    } catch {
      /* best-effort */
    }
  }
  return s;
}

function ensureState(): RegistryState {
  if (state) return state;
  state = load();
  return state;
}

function persist(s: RegistryState): void {
  if (process.env.STORE_BACKEND === "postgres") {
    // In Firestore mode, individual instance docs are written through by the
    // mutators (see writeThroughInstance). The whole-file snapshot is skipped.
    return;
  }
  try {
    const p = registryPath();
    fs.mkdirSync(path.dirname(p), { recursive: true });
    const entries = Array.from(s.byCollectible.values()).map(serialize);
    fs.writeFileSync(p, JSON.stringify({ entries }, null, 2));
  } catch {
    /* best-effort */
  }
}

// ---- Firestore durability (gacha_instances collection) ----
const instancePending: Promise<void>[] = [];
let registryHydrated = false;

function instanceStore() {
  // Lazy import keeps pg out of file-mode cold starts.
  return import("../db/doc-store").then((m) =>
    m.docStore<Record<string, unknown>>("gacha_instances"),
  );
}

function writeThroughInstance(e: InstanceEntry): void {
  if (process.env.STORE_BACKEND !== "postgres") return;
  instancePending.push(
    (async () => {
      const store = await instanceStore();
      await store.put(e.collectibleId, serialize(e), {
        ownerUid: e.ownerUid,
        status: e.status,
        batchId: e.batchId,
        characterId: e.characterId,
        imageUrl: e.imageUrl,
      });
    })().catch((err) => console.error(`[registry] write-through failed for ${e.collectibleId}:`, err)),
  );
}

function removeInstance(collectibleId: string): void {
  if (process.env.STORE_BACKEND !== "postgres") return;
  instancePending.push(
    (async () => {
      const store = await instanceStore();
      await store.remove(collectibleId);
    })().catch((err) => console.error(`[registry] remove failed for ${collectibleId}:`, err)),
  );
}

/** Awaits pending Firestore writes (call before responding to a mutation). */
export async function flushRegistry(): Promise<void> {
  const inflight = instancePending.splice(0, instancePending.length);
  await Promise.allSettled(inflight);
}

/** Cold-start hydration from Firestore (no-op in file mode). */
export async function ensureRegistryHydrated(): Promise<void> {
  if (registryHydrated) return;
  if (process.env.STORE_BACKEND !== "postgres") {
    registryHydrated = true;
    return;
  }
  const store = await instanceStore();
  const rows = await store.loadAll();
  const s: RegistryState = {
    byCollectible: new Map(),
    byBatch: new Map(),
    byCharacterBaseImage: new Map(),
  };
  for (const raw of rows) {
    const e = deserialize(raw);
    const upgraded = upgradeLegacyCdnUrl(e.imageUrl);
    if (upgraded !== e.imageUrl) {
      e.imageUrl = upgraded;
      writeThroughInstance(e);
    }
    s.byCollectible.set(e.collectibleId, e);
    if (e.batchId) s.byBatch.set(e.batchId, e.collectibleId);
    if (e.status === "collected" && e.imageUrl) {
      if (!s.byCharacterBaseImage.has(e.characterId)) {
        s.byCharacterBaseImage.set(e.characterId, e.imageUrl);
      }
    }
  }
  state = s;
  registryHydrated = true;
}

function serialize(e: InstanceEntry): Record<string, unknown> {
  return {
    collectibleId: e.collectibleId,
    templateId: e.templateId,
    characterId: e.characterId,
    variationId: e.variationId,
    ownerUid: e.ownerUid,
    batchId: e.batchId,
    status: e.status,
    displayName: e.displayName,
    characterName: e.characterName,
    variationName: e.variationName,
    gachaTier: e.gachaTier,
    imageUrl: e.imageUrl,
    claimedAt: e.claimedAt,
    collectedAt: e.collectedAt,
  };
}

function deserialize(raw: Record<string, unknown>): InstanceEntry {
  const characterId = String(raw.characterId);
  const variationId = String(raw.variationId);
  const collectibleId = (raw.collectibleId as string) ?? templateId(characterId, variationId);
  return {
    collectibleId,
    characterId,
    variationId,
    templateId: (raw.templateId as string) ?? templateId(characterId, variationId),
    ownerUid: String(raw.ownerUid),
    batchId: (raw.batchId as string) ?? null,
    status: raw.status === "collected" ? "collected" : "pending",
    displayName: (raw.displayName as string) ?? null,
    characterName: (raw.characterName as string) ?? null,
    variationName: (raw.variationName as string) ?? null,
    gachaTier: (raw.gachaTier as string) ?? null,
    imageUrl: (raw.imageUrl as string) ?? null,
    claimedAt: (raw.claimedAt as string) ?? new Date().toISOString(),
    collectedAt: (raw.collectedAt as string) ?? null,
  };
}

function generateInstanceId(): string {
  return "inst_" + crypto.randomBytes(8).toString("hex");
}

export interface ClaimMetadata {
  displayName?: string;
  characterName?: string;
  variationName?: string;
  gachaTier?: string;
  batchId?: string;
}

/**
 * Consumes case stock and mints a unique owned instance (Registry.claim_instance/4).
 * Returns the instance id, or null when the slot is sold out.
 */
export function claimInstance(
  characterId: string,
  variationId: string,
  uid: string,
  metadata: ClaimMetadata = {},
): string | null {
  const s = ensureState();
  if (!consume(characterId, variationId)) return null;

  const instanceId = generateInstanceId();
  const now = new Date().toISOString();
  const entry: InstanceEntry = {
    collectibleId: instanceId,
    characterId,
    variationId,
    templateId: templateId(characterId, variationId),
    ownerUid: uid,
    batchId: metadata.batchId ?? null,
    status: "pending",
    displayName: metadata.displayName ?? null,
    characterName: metadata.characterName ?? null,
    variationName: metadata.variationName ?? null,
    gachaTier: metadata.gachaTier ?? null,
    imageUrl: null,
    claimedAt: now,
    collectedAt: null,
  };
  s.byCollectible.set(instanceId, entry);
  if (entry.batchId) s.byBatch.set(entry.batchId, instanceId);
  persist(s);
  writeThroughInstance(entry);
  return instanceId;
}

/** Associates a created batch id with a pending claim (Registry.attach_batch/2). */
export function attachBatch(collectibleId: string, batchId: string): boolean {
  const s = ensureState();
  const entry = s.byCollectible.get(collectibleId);
  if (!entry) return false;
  entry.batchId = batchId;
  s.byBatch.set(batchId, collectibleId);
  persist(s);
  writeThroughInstance(entry);
  return true;
}

/** Marks a pending claim collected after generation succeeds (Registry.finalize/2). */
export function finalize(batchId: string, imageUrl: string | null): boolean {
  const s = ensureState();
  const collectibleId = s.byBatch.get(batchId);
  if (!collectibleId) return false;
  const entry = s.byCollectible.get(collectibleId);
  if (!entry) return false;
  entry.status = "collected";
  entry.imageUrl = imageUrl;
  entry.collectedAt = new Date().toISOString();

  if (imageUrl && !s.byCharacterBaseImage.has(entry.characterId)) {
    s.byCharacterBaseImage.set(entry.characterId, imageUrl);
  }

  persist(s);
  writeThroughInstance(entry);
  return true;
}

/** Releases a claim by collectible id when batch creation fails (release_collectible/1). */
export function releaseCollectible(collectibleId: string): void {
  const s = ensureState();
  const entry = s.byCollectible.get(collectibleId);
  if (!entry) return;
  restore(entry.characterId, entry.variationId);
  s.byCollectible.delete(collectibleId);
  if (entry.batchId) s.byBatch.delete(entry.batchId);
  persist(s);
  removeInstance(collectibleId);
}

/** Returns a collectible entry by id (Registry.get_collectible/1). */
export function getCollectible(collectibleId: string): InstanceEntry | undefined {
  return ensureState().byCollectible.get(collectibleId);
}

/** Returns a collectible entry by batch id. */
export function getCollectibleByBatchId(batchId: string): InstanceEntry | undefined {
  const s = ensureState();
  const collectibleId = s.byBatch.get(batchId);
  if (!collectibleId) return undefined;
  return s.byCollectible.get(collectibleId);
}

/** Transfers collected ownership (Registry.transfer_ownership/3). */
export function transferOwnership(
  collectibleId: string,
  fromUid: string,
  toUid: string,
): { ok: true } | { ok: false; error: string } {
  const s = ensureState();
  const entry = s.byCollectible.get(collectibleId);
  if (!entry) return { ok: false, error: "not_found" };
  if (entry.ownerUid !== fromUid) return { ok: false, error: "not_owner" };
  if (entry.status !== "collected") return { ok: false, error: "collectible_not_collected" };
  entry.ownerUid = toUid;
  persist(s);
  writeThroughInstance(entry);
  return { ok: true };
}

/** Every owned instance for a user, pending + collected (Registry.list_inventory/1). */
export function listInventory(ownerUid: string): InstanceEntry[] {
  return Array.from(ensureState().byCollectible.values())
    .filter((e) => e.ownerUid === ownerUid)
    .sort((a, b) => (a.collectedAt ?? a.claimedAt).localeCompare(b.collectedAt ?? b.claimedAt));
}

/** Collected items, optionally filtered by owner (Registry.list_collected/1). */
export function listCollected(ownerUid: string | null = null): InstanceEntry[] {
  return Array.from(ensureState().byCollectible.values())
    .filter((e) => e.status === "collected" && (ownerUid === null || e.ownerUid === ownerUid))
    .sort((a, b) => (a.collectedAt ?? "").localeCompare(b.collectedAt ?? ""));
}

/** Owned (character, variation) template ids for novelty weighting. */
export function ownedTemplateIds(ownerUid: string): Set<string> {
  const out = new Set<string>();
  for (const e of ensureState().byCollectible.values()) {
    if (e.ownerUid === ownerUid) out.add(e.templateId);
  }
  return out;
}

/** Character ids the user owns at least one variation of. */
export function ownedCharacterIds(ownerUid: string): Set<string> {
  const out = new Set<string>();
  for (const e of ensureState().byCollectible.values()) {
    if (e.ownerUid === ownerUid) out.add(e.characterId);
  }
  return out;
}

/**
 * Returns the image URL of the first collected instance for a character,
 * representing the dynamically generated base image.
 */
export async function getCharacterBaseImageUrl(characterId: string): Promise<string | null> {
  const s = ensureState();
  const cached = s.byCharacterBaseImage.get(characterId);
  if (cached) return cached;

  if (dbEnabled()) {
    try {
      const pool = getPool();
      const client = await pool.connect();
      try {
        const res = await client.query(
          `SELECT payload->>'imageUrl' AS image_url FROM gacha_instances
           WHERE payload->>'characterId' = $1 AND payload->>'status' = 'collected'
           LIMIT 1`,
          [characterId],
        );
        if (res.rows.length > 0) {
          const imageUrl = res.rows[0].image_url as string | undefined;
          if (imageUrl) {
            s.byCharacterBaseImage.set(characterId, imageUrl);
            return imageUrl;
          }
        }
      } finally {
        client.release();
      }
    } catch (e) {
      console.error(`[registry] failed to query base image from db for ${characterId}:`, e);
    }
  }

  return null;
}

export function reset(): void {
  try {
    fs.rmSync(registryPath(), { force: true });
  } catch {
    /* ignore */
  }
  state = { byCollectible: new Map(), byBatch: new Map(), byCharacterBaseImage: new Map() };
}

export function clearInMemoryState(): void {
  state = null;
  registryHydrated = false;
}

export { parseTemplateId };


import fs from "node:fs";
import path from "node:path";
import { STOCK_PATH } from "../config";
import { loadIndex, templateId, parseTemplateId, defaultCopiesPerVariation } from "./catalog";
import { loadBlueprint, slotCopies, characterCapacity } from "./blueprint";

/**
 * Tracks remaining print-run stock per (characterId, variationId) slot.
 * Port of backend/lib/avatar_backend/gacha/stock.ex (a GenServer in Elixir).
 *
 * In the Node runtime we use a process-level singleton seeded lazily from the
 * collection blueprint, persisted to stock.json in the same shape the Elixir
 * app reads/writes so the two backends can share runtime data.
 *
 * NOTE: Next.js dev may run multiple workers; for production-grade correctness
 * this should move to Firestore (see backend/lib/.../batches/store/firestore.ex
 * for the pattern). This file-backed store matches the Elixir DEV behaviour.
 */

interface StockState {
  slots: Record<string, number>; // template_id -> remaining
  capacities: Record<string, number>; // characterId -> total capacity
  slotCapacities: Record<string, number>; // template_id -> capacity
  characterRemaining: Record<string, number>; // characterId -> remaining
  // Lazy collection templates: characterId -> categoryId, categoryId -> {variationId: copies}
  collectionCharacters: Record<string, string>;
  categorySlotCopies: Record<string, Record<string, number>>;
}

let state: StockState | null = null;

function emptyState(): StockState {
  return {
    slots: {},
    capacities: {},
    slotCapacities: {},
    characterRemaining: {},
    collectionCharacters: {},
    categorySlotCopies: {},
  };
}

function seedFromCatalog(): StockState {
  const s = emptyState();
  const index = loadIndex();
  const blueprint = loadBlueprint("collection-standard");
  const caseConfig = index.boosterCase;

  // Seed collection characters from category aggregates + blueprint templates
  // (Stock.seed_collection_from_blueprint/2).
  const categoriesDir = path.join(process.cwd(), "backend", "priv", "gacha", "categories");
  if (blueprint && fs.existsSync(categoriesDir)) {
    for (const file of fs.readdirSync(categoriesDir)) {
      if (!file.endsWith(".json")) continue;
      const cat = JSON.parse(fs.readFileSync(path.join(categoriesDir, file), "utf8")) as {
        id?: string;
        characterIds?: string[];
      };
      if (!cat.id || !Array.isArray(cat.characterIds) || cat.characterIds.length === 0) continue;

      const copies = slotCopies(blueprint, cat.id);
      const charCapacity = characterCapacity(blueprint, cat.id);
      const templates: Record<string, number> = {};
      for (const [vid, c] of Object.entries(copies)) templates[vid] = Math.max(c, 1);

      if (!s.categorySlotCopies[cat.id]) s.categorySlotCopies[cat.id] = templates;
      for (const characterId of cat.characterIds) {
        s.collectionCharacters[characterId] = cat.id;
        s.capacities[characterId] = charCapacity;
        s.characterRemaining[characterId] = charCapacity;
      }
    }
  }

  // Seed legacy (non-collection) characters from index defaults
  // (Stock.seed_legacy_characters/2).
  const legacy = index.characters.filter((c) => !s.collectionCharacters[c.id]);
  for (const character of legacy) {
    const variations = character.variations.length ? character.variations : index.variationDefaults;
    const variationCount = variations.length;
    let total = 0;
    for (const v of variations) {
      const copies = Math.max(
        v.copiesPerCase || defaultCopiesPerVariation(variationCount, caseConfig),
        1,
      );
      const key = templateId(character.id, v.id);
      s.slots[key] = copies;
      s.slotCapacities[key] = copies;
      total += copies;
    }
    s.capacities[character.id] = total;
    s.characterRemaining[character.id] = total;
  }

  return s;
}

function loadPersisted(): StockState | null {
  if (!fs.existsSync(STOCK_PATH)) return null;
  try {
    const json = JSON.parse(fs.readFileSync(STOCK_PATH, "utf8")) as {
      slots?: Record<string, number>;
      capacities?: Record<string, number>;
      characterRemaining?: Record<string, number>;
    };
    if (!json.slots || !json.capacities) return null;
    const s = emptyState();
    s.slots = json.slots;
    s.capacities = json.capacities;
    s.slotCapacities = { ...json.slots };
    s.characterRemaining = json.characterRemaining ?? recomputeCharacterRemaining(json.slots);
    // collectionCharacters / categorySlotCopies are re-derived lazily from
    // catalog on persisted loads (Elixir leaves them empty too).
    const seeded = seedFromCatalog();
    s.collectionCharacters = seeded.collectionCharacters;
    s.categorySlotCopies = seeded.categorySlotCopies;
    return s;
  } catch {
    return null;
  }
}

function recomputeCharacterRemaining(slots: Record<string, number>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [key, count] of Object.entries(slots)) {
    const parsed = parseTemplateId(key);
    const cid = parsed ? parsed[0] : key;
    out[cid] = (out[cid] ?? 0) + count;
  }
  return out;
}

function ensureState(): StockState {
  if (state) return state;
  const persisted = loadPersisted();
  state = persisted ?? persist(seedFromCatalog());
  return state;
}

function persist(s: StockState): StockState {
  if (process.env.GACHA_SKIP_STOCK_PERSIST === "1") return s;
  if (process.env.STORE_BACKEND === "firestore") {
    // Firestore mode: the aggregate doc is written through by writeThrough();
    // the JSON file snapshot is skipped (matches the other stores).
    writeThrough(s);
    return s;
  }
  try {
    fs.mkdirSync(path.dirname(STOCK_PATH), { recursive: true });
    fs.writeFileSync(
      STOCK_PATH,
      JSON.stringify(
        {
          slots: s.slots,
          capacities: s.capacities,
          characterRemaining: s.characterRemaining,
        },
        null,
        2,
      ),
    );
  } catch {
    /* best-effort in serverless; production should use Firestore */
  }
  return s;
}

// ---- Firestore durability (gacha_stock/state aggregate doc) ----
//
// Stock is a single mutable aggregate (the lazily-materialized collection slots
// plus legacy slots). Capacities/templates are re-derived from the catalog on
// every cold start, so only the mutable deltas (slots + characterRemaining) are
// persisted — exactly the shape the file store writes. Write-through fires on
// each consume/restore; flushStock() awaits it before a mutation is ack'd.

const stockPending: Promise<void>[] = [];
let stockHydrated = false;
const STOCK_COLLECTION = "gacha_stock";
const STOCK_DOC = "state";

function writeThrough(s: StockState): void {
  if (process.env.STORE_BACKEND !== "firestore") return;
  const payload = { slots: s.slots, characterRemaining: s.characterRemaining };
  stockPending.push(
    (async () => {
      const { getDb } = await import("../firestore/admin");
      const db = await getDb();
      await db
        .collection(STOCK_COLLECTION)
        .doc(STOCK_DOC)
        .set({ payload: JSON.stringify(payload), updatedAt: new Date().toISOString() });
    })().catch((e) => console.error("[stock] Firestore write-through failed:", e)),
  );
}

/** Awaits pending Firestore writes (call before responding to a mutation). */
export async function flushStock(): Promise<void> {
  const inflight = stockPending.splice(0, stockPending.length);
  await Promise.allSettled(inflight);
}

/** Cold-start hydration from Firestore (no-op in file mode). */
export async function ensureStockHydrated(): Promise<void> {
  if (process.env.STORE_BACKEND !== "firestore") return;
  if (stockHydrated) return;
  // Seed capacities/templates from the catalog, then overlay persisted deltas.
  const seeded = seedFromCatalog();
  try {
    const { getDb } = await import("../firestore/admin");
    const db = await getDb();
    const snap = await db.collection(STOCK_COLLECTION).doc(STOCK_DOC).get();
    if (snap.exists) {
      const data = snap.data() as { payload?: string };
      if (typeof data.payload === "string") {
        const parsed = JSON.parse(data.payload) as {
          slots?: Record<string, number>;
          characterRemaining?: Record<string, number>;
        };
        if (parsed.slots) seeded.slots = { ...seeded.slots, ...parsed.slots };
        if (parsed.characterRemaining) {
          seeded.characterRemaining = { ...seeded.characterRemaining, ...parsed.characterRemaining };
        }
      }
    }
  } catch (e) {
    console.error("[stock] Firestore hydrate failed; using catalog seed:", e);
  }
  state = seeded;
  stockHydrated = true;
}

function defaultSlotCopies(s: StockState, key: string): number {
  const parsed = parseTemplateId(key);
  if (!parsed) return s.slotCapacities[key] ?? 0;
  const [characterId, variationId] = parsed;
  const categoryId = s.collectionCharacters[characterId];
  if (categoryId) {
    const templates = s.categorySlotCopies[categoryId];
    if (templates) return templates[variationId] ?? 0;
  }
  return s.slotCapacities[key] ?? 0;
}

function slotRemaining(s: StockState, key: string): number {
  const count = s.slots[key];
  return typeof count === "number" ? count : defaultSlotCopies(s, key);
}

// ---- Public API (mirrors Stock GenServer calls) ----

export function characterRemaining(characterId: string): number {
  return ensureState().characterRemaining[characterId] ?? 0;
}

export function characterCapacityOf(characterId: string): number {
  return ensureState().capacities[characterId] ?? 0;
}

export function remaining(characterId: string, variationId: string): number {
  return slotRemaining(ensureState(), templateId(characterId, variationId));
}

/** Lists [characterId, variationId] slots that still have stock. */
export function availableSlots(): Array<[string, string]> {
  const s = ensureState();
  const out: Array<[string, string]> = [];

  // Legacy (non-collection) slots
  for (const [key, count] of Object.entries(s.slots)) {
    if (count <= 0) continue;
    const parsed = parseTemplateId(key);
    if (!parsed) continue;
    if (s.collectionCharacters[parsed[0]]) continue;
    out.push(parsed);
  }

  // Collection slots (lazily materialized)
  for (const [characterId, rem] of Object.entries(s.characterRemaining)) {
    if (rem <= 0) continue;
    const categoryId = s.collectionCharacters[characterId];
    if (!categoryId) continue;
    const templates = s.categorySlotCopies[categoryId] ?? {};
    for (const variationId of Object.keys(templates)) {
      if (slotRemaining(s, templateId(characterId, variationId)) > 0) {
        out.push([characterId, variationId]);
      }
    }
  }
  return out;
}

/** Atomically consumes one copy from a variation slot (Stock.consume/2). */
export function consume(characterId: string, variationId: string): boolean {
  const s = ensureState();
  const key = templateId(characterId, variationId);
  const count = slotRemaining(s, key);
  if (count <= 0) return false;
  const cap = s.slotCapacities[key] && s.slotCapacities[key] > 0 ? s.slotCapacities[key] : defaultSlotCopies(s, key);
  s.slots[key] = count - 1;
  s.slotCapacities[key] = cap;
  s.characterRemaining[characterId] = Math.max((s.characterRemaining[characterId] ?? 0) - 1, 0);
  persist(s);
  return true;
}

/** Returns a consumed copy when generation fails/cancels (Stock.restore/2). */
export function restore(characterId: string, variationId: string): void {
  const s = ensureState();
  const key = templateId(characterId, variationId);
  const current = slotRemaining(s, key);
  const cap = s.slotCapacities[key] && s.slotCapacities[key] > 0 ? s.slotCapacities[key] : defaultSlotCopies(s, key);
  const charCap = s.capacities[characterId] ?? 0;
  s.slots[key] = Math.min(current + 1, cap);
  s.slotCapacities[key] = cap;
  s.characterRemaining[characterId] = Math.min((s.characterRemaining[characterId] ?? 0) + 1, charCap);
  persist(s);
}

/** Resets all stock (Stock.reset/0 — dev/test only). */
export function reset(): void {
  try {
    fs.rmSync(STOCK_PATH, { force: true });
  } catch {
    /* ignore */
  }
  state = persist(seedFromCatalog());
}

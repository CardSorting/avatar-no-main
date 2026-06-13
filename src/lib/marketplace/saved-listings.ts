import fs from "node:fs";
import path from "node:path";

/**
 * Per-user saved marketplace listings (watch without bidding).
 * Port of backend/lib/avatar_backend/marketplace/saved_listings.ex.
 *
 * Keys are "characterId:auctionId". File-backed in dev (saved_listings.json);
 * Firestore doc-per-user write-through + hydration when STORE_BACKEND=firestore.
 */

const GACHA_DATA_DIR = process.env.GACHA_DATA_DIR || path.join(process.cwd(), "backend", "tmp", "gacha");

let byUser: Map<string, string[]> | null = null;
let loaded = false;
const pending: Promise<void>[] = [];

function filePath(): string {
  return path.join(GACHA_DATA_DIR, "saved_listings.json");
}

function listingKey(characterId: string, auctionId: string): string {
  return `${characterId}:${auctionId}`;
}

function ensure(): Map<string, string[]> {
  if (byUser) return byUser;
  byUser = new Map();
  if (process.env.STORE_BACKEND !== "firestore") {
    try {
      const p = filePath();
      if (fs.existsSync(p)) {
        const json = JSON.parse(fs.readFileSync(p, "utf8")) as { users?: Record<string, string[]> };
        for (const [uid, keys] of Object.entries(json.users ?? {})) {
          if (Array.isArray(keys)) byUser.set(uid, keys);
        }
      }
    } catch {
      /* ignore corrupt file */
    }
  }
  loaded = true;
  return byUser;
}

function persist(): void {
  if (process.env.STORE_BACKEND === "firestore") return; // doc write-through below
  try {
    const p = filePath();
    fs.mkdirSync(path.dirname(p), { recursive: true });
    const users: Record<string, string[]> = {};
    for (const [uid, keys] of ensure()) users[uid] = keys;
    fs.writeFileSync(p, JSON.stringify({ users }, null, 2));
  } catch {
    /* best-effort */
  }
}

// ---- Firestore (marketplace_saved_listings, one doc per user) ----

function slStore() {
  return import("../firestore/doc-store").then((m) =>
    m.docStore<{ uid: string; keys: string[] }>("marketplace_saved_listings"),
  );
}

function writeThrough(uid: string, keys: string[]): void {
  if (process.env.STORE_BACKEND !== "firestore") return;
  pending.push(
    (async () => {
      const s = await slStore();
      await s.put(uid, { uid, keys });
    })().catch((e) => console.error(`[saved-listings] write-through failed for ${uid}:`, e)),
  );
}

export async function flushSavedListings(): Promise<void> {
  const inflight = pending.splice(0, pending.length);
  await Promise.allSettled(inflight);
}

export async function ensureSavedListingsHydrated(): Promise<void> {
  if (process.env.STORE_BACKEND !== "firestore") return;
  if (loaded && byUser) return;
  const rows = await (await slStore()).loadAll();
  const m = new Map<string, string[]>();
  for (const r of rows) if (r.uid && Array.isArray(r.keys)) m.set(r.uid, r.keys);
  byUser = m;
  loaded = true;
}

/** Saved listing keys for a user (SavedListings.list/1). */
export function listSaved(uid: string | null | undefined): string[] {
  if (!uid) return [];
  return ensure().get(uid) ?? [];
}

/** Whether the user saved a specific listing (SavedListings.saved?/3). */
export function isSaved(uid: string | null | undefined, characterId: string, auctionId: string): boolean {
  if (!uid) return false;
  return (ensure().get(uid) ?? []).includes(listingKey(characterId, auctionId));
}

/** Adds/removes a listing from the user's saved list (SavedListings.toggle/3). */
export function toggleSaved(uid: string, characterId: string, auctionId: string): { saved: boolean } {
  const key = listingKey(characterId, auctionId);
  const map = ensure();
  const current = map.get(uid) ?? [];
  let next: string[];
  let saved: boolean;
  if (current.includes(key)) {
    next = current.filter((k) => k !== key);
    saved = false;
  } else {
    next = [key, ...current];
    saved = true;
  }
  map.set(uid, next);
  persist();
  writeThrough(uid, next);
  return { saved };
}

/** Parses a "characterId:auctionId" key into its parts. */
export function parseListingKey(key: string): { characterId: string; auctionId: string } | null {
  const idx = key.indexOf(":");
  if (idx === -1) return null;
  return { characterId: key.slice(0, idx), auctionId: key.slice(idx + 1) };
}

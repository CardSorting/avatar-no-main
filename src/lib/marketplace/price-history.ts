import fs from "node:fs";
import path from "node:path";

/**
 * Persisted per-character sale snapshots for floor-over-time history.
 * Port of backend/lib/avatar_backend/marketplace/price_history.ex.
 *
 * Appends a row when an auction settles with a winning bid. File-backed in dev
 * (price_history.json under GACHA_DATA_DIR); Firestore write-through +
 * cold-start hydration when STORE_BACKEND=firestore.
 */

const GACHA_DATA_DIR = process.env.GACHA_DATA_DIR || path.join(process.cwd(), "backend", "tmp", "gacha");

interface SaleEntry {
  characterId: string;
  auctionId: string;
  salePrice: number;
  floorPrice: number | null;
  title: string | null;
  soldAt: string; // ISO
}

let entries: SaleEntry[] | null = null;
let loaded = false;
const pending: Promise<void>[] = [];

function filePath(): string {
  return path.join(GACHA_DATA_DIR, "price_history.json");
}

function ensure(): SaleEntry[] {
  if (entries) return entries;
  entries = [];
  if (process.env.STORE_BACKEND !== "firestore") {
    try {
      const p = filePath();
      if (fs.existsSync(p)) {
        const json = JSON.parse(fs.readFileSync(p, "utf8")) as { entries?: SaleEntry[] };
        entries = (json.entries ?? []).map(normalize);
      }
    } catch {
      /* ignore corrupt file */
    }
  }
  loaded = true;
  return entries;
}

function normalize(raw: Partial<SaleEntry>): SaleEntry {
  return {
    characterId: String(raw.characterId ?? ""),
    auctionId: String(raw.auctionId ?? ""),
    salePrice: typeof raw.salePrice === "number" ? raw.salePrice : 0,
    floorPrice: typeof raw.floorPrice === "number" ? raw.floorPrice : null,
    title: typeof raw.title === "string" ? raw.title : null,
    soldAt: typeof raw.soldAt === "string" ? raw.soldAt : new Date().toISOString(),
  };
}

function persist(): void {
  if (process.env.STORE_BACKEND === "firestore") return; // doc write-through below
  try {
    const p = filePath();
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, JSON.stringify({ entries: ensure() }, null, 2));
  } catch {
    /* best-effort */
  }
}

// ---- Firestore (marketplace_price_history collection, one doc per sale) ----

function phStore() {
  return import("../firestore/doc-store").then((m) => m.docStore<SaleEntry>("marketplace_price_history"));
}

function writeThrough(entry: SaleEntry): void {
  if (process.env.STORE_BACKEND !== "firestore") return;
  pending.push(
    (async () => {
      const s = await phStore();
      await s.put(`${entry.characterId}:${entry.auctionId}`, entry, { characterId: entry.characterId });
    })().catch((e) => console.error(`[price-history] write-through failed:`, e)),
  );
}

export async function flushPriceHistory(): Promise<void> {
  const inflight = pending.splice(0, pending.length);
  await Promise.allSettled(inflight);
}

export async function ensurePriceHistoryHydrated(): Promise<void> {
  if (process.env.STORE_BACKEND !== "firestore") return;
  if (loaded && entries) return;
  const rows = await (await phStore()).loadAll();
  entries = rows.map(normalize);
  loaded = true;
}

// ---- labels (Presenter.format_credits / floor_price_label / sold_at_label) ----

export function formatCredits(amount: number): string {
  return `${amount.toLocaleString("en-US")} credits`;
}
function floorPriceLabel(price: number | null): string {
  return price == null ? "No listings yet" : `From ${formatCredits(price)}`;
}
function soldAtLabel(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  if (Number.isNaN(diff)) return "Recently sold";
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

function present(e: SaleEntry): Record<string, unknown> {
  return {
    characterId: e.characterId,
    auctionId: e.auctionId,
    salePrice: e.salePrice,
    salePriceLabel: formatCredits(e.salePrice),
    floorPrice: e.floorPrice,
    floorPriceLabel: floorPriceLabel(e.floorPrice),
    title: e.title,
    soldAt: e.soldAt,
    soldAtLabel: soldAtLabel(e.soldAt),
  };
}

/** Records a completed sale (PriceHistory.record_sale/1). Idempotent per auction. */
export function recordSale(attrs: {
  characterId: string;
  auctionId: string;
  salePrice: number;
  floorPrice?: number | null;
  title?: string | null;
  soldAt?: string;
}): void {
  const list = ensure();
  if (list.some((e) => e.auctionId === attrs.auctionId)) return; // idempotent
  const entry = normalize({
    characterId: attrs.characterId,
    auctionId: attrs.auctionId,
    salePrice: attrs.salePrice,
    floorPrice: attrs.floorPrice ?? null,
    title: attrs.title ?? null,
    soldAt: attrs.soldAt ?? new Date().toISOString(),
  });
  list.unshift(entry);
  persist();
  writeThrough(entry);
}

/** Sale snapshots for a character, newest first (PriceHistory.list_for_character/2). */
export function listForCharacter(characterId: string, limit = 30): Array<Record<string, unknown>> {
  return ensure()
    .filter((e) => e.characterId === characterId)
    .sort((a, b) => b.soldAt.localeCompare(a.soldAt))
    .slice(0, limit)
    .map(present);
}

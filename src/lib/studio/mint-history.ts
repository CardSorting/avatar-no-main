import fs from "node:fs";
import path from "node:path";
import { GACHA_DATA_DIR } from "../config";
import { formatCredits } from "../marketplace/price-history";

/**
 * Per-collection mint price history for charts.
 * Mirrors marketplace/price-history.ts.
 */

export interface MintHistoryEntry {
  collectionId: string;
  shareId: string;
  shareIndex: number;
  mintPrice: number;
  minterId: string;
  minterName: string;
  mintedAt: string;
}

let entries: MintHistoryEntry[] | null = null;
let loaded = false;
const pending: Promise<void>[] = [];

function filePath(): string {
  return path.join(GACHA_DATA_DIR, "studio", "mint_history.json");
}

function ensure(): MintHistoryEntry[] {
  if (entries) return entries;
  entries = [];
  if (process.env.STORE_BACKEND !== "firestore") {
    try {
      const p = filePath();
      if (fs.existsSync(p)) {
        const json = JSON.parse(fs.readFileSync(p, "utf8")) as { entries?: MintHistoryEntry[] };
        entries = json.entries ?? [];
      }
    } catch {
      /* ignore */
    }
  }
  loaded = true;
  return entries;
}

function persist(): void {
  if (process.env.STORE_BACKEND === "firestore") return;
  try {
    const p = filePath();
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, JSON.stringify({ entries: ensure() }, null, 2));
  } catch {
    /* best-effort */
  }
}

function mhStore() {
  return import("../firestore/doc-store").then((m) => m.docStore<MintHistoryEntry>("studio_mint_history"));
}

function writeThrough(entry: MintHistoryEntry): void {
  if (process.env.STORE_BACKEND !== "firestore") return;
  pending.push(
    (async () => {
      const s = await mhStore();
      await s.put(`${entry.collectionId}:${entry.shareId}`, entry, {
        collectionId: entry.collectionId,
      });
    })().catch((e) => console.error("[studio/mint-history] write-through failed:", e)),
  );
}

export async function flushMintHistory(): Promise<void> {
  await Promise.allSettled(pending.splice(0, pending.length));
}

export async function ensureMintHistoryHydrated(): Promise<void> {
  if (process.env.STORE_BACKEND !== "firestore") return;
  if (loaded && entries) return;
  entries = await (await mhStore()).loadAll();
  loaded = true;
}

function soldAtLabel(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  if (Number.isNaN(diff)) return "Recently";
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

export function recordMintHistory(entry: MintHistoryEntry): void {
  const list = ensure();
  if (list.some((e) => e.shareId === entry.shareId)) return;
  list.unshift(entry);
  persist();
  writeThrough(entry);
}

export function listForCollection(
  collectionId: string,
  limit = 50,
): Array<Record<string, unknown>> {
  return ensure()
    .filter((e) => e.collectionId === collectionId)
    .sort((a, b) => b.mintedAt.localeCompare(a.mintedAt))
    .slice(0, limit)
    .map((e) => ({
      shareId: e.shareId,
      shareIndex: e.shareIndex,
      mintPrice: e.mintPrice,
      mintPriceLabel: formatCredits(e.mintPrice),
      minterName: e.minterName,
      mintedAt: e.mintedAt,
      mintedAtLabel: soldAtLabel(e.mintedAt),
    }));
}

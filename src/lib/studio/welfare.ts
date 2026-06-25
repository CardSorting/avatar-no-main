import fs from "node:fs";
import path from "node:path";
import { GACHA_DATA_DIR } from "../config";

/**
 * Studio mint welfare / anti-bot limits (per-user daily caps).
 * Separate from gacha pity — prevents mint farming on new accounts.
 */

const DAILY_MINT_CAP = Number(process.env.STUDIO_DAILY_MINT_CAP ?? 20);
const NEW_USER_DAILY_CAP = Number(process.env.STUDIO_NEW_USER_DAILY_CAP ?? 5);
const NEW_USER_MINT_THRESHOLD = Number(process.env.STUDIO_NEW_USER_MINT_THRESHOLD ?? 10);

interface WelfareState {
  uid: string;
  dailyMints: number;
  dailyWindow: string;
  lifetimeMints: number;
}

let states: Map<string, WelfareState> | null = null;
const welfarePending: Promise<void>[] = [];
let welfareHydrated = false;

function welfarePath(): string {
  return path.join(GACHA_DATA_DIR, "studio", "welfare.json");
}

function todayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function ensureStates(): Map<string, WelfareState> {
  if (!states) {
    states = new Map();
    const p = welfarePath();
    if (fs.existsSync(p)) {
      try {
        const json = JSON.parse(fs.readFileSync(p, "utf8")) as { items?: WelfareState[] };
        for (const item of json.items ?? []) states.set(item.uid, item);
      } catch {
        /* ignore */
      }
    }
  }
  return states;
}

function persistStates(): void {
  if (process.env.STORE_BACKEND === "firestore") return;
  try {
    const p = welfarePath();
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, JSON.stringify({ items: Array.from(ensureStates().values()) }, null, 2));
  } catch {
    /* best-effort */
  }
}

function welfareStore() {
  return import("../firestore/doc-store").then((m) => m.docStore<WelfareState>("studio_welfare"));
}

function writeThrough(uid: string, state: WelfareState): void {
  if (process.env.STORE_BACKEND !== "firestore") return;
  welfarePending.push(
    (async () => {
      const store = await welfareStore();
      await store.put(uid, state, { uid, dailyWindow: state.dailyWindow });
    })().catch((e) => console.error(`[studio] welfare write-through failed for ${uid}:`, e)),
  );
}

export async function flushStudioWelfare(): Promise<void> {
  const inflight = welfarePending.splice(0, welfarePending.length);
  await Promise.allSettled(inflight);
}

export async function ensureStudioWelfareHydrated(): Promise<void> {
  if (welfareHydrated) return;
  if (process.env.STORE_BACKEND !== "firestore") {
    welfareHydrated = true;
    return;
  }
  const store = await welfareStore();
  const rows = await store.loadAll();
  states = new Map(rows.map((r) => [r.uid, r]));
  welfareHydrated = true;
}

function getState(uid: string): WelfareState {
  const map = ensureStates();
  const today = todayKey();
  let s = map.get(uid);
  if (!s) {
    s = { uid, dailyMints: 0, dailyWindow: today, lifetimeMints: 0 };
    map.set(uid, s);
  }
  if (s.dailyWindow !== today) {
    s.dailyWindow = today;
    s.dailyMints = 0;
  }
  return s;
}

export type WelfareCheck = { ok: true } | { ok: false; error: "mint_daily_cap" | "mint_new_user_cap" };

export function checkStudioMintWelfare(uid: string): WelfareCheck {
  const s = getState(uid);
  const cap =
    s.lifetimeMints < NEW_USER_MINT_THRESHOLD ? NEW_USER_DAILY_CAP : DAILY_MINT_CAP;
  if (s.dailyMints >= cap) {
    return { ok: false, error: s.lifetimeMints < NEW_USER_MINT_THRESHOLD ? "mint_new_user_cap" : "mint_daily_cap" };
  }
  return { ok: true };
}

export function recordStudioMint(uid: string): void {
  const s = getState(uid);
  s.dailyMints += 1;
  s.lifetimeMints += 1;
  persistStates();
  writeThrough(uid, s);
}

export function studioWelfareSummary(uid: string) {
  const s = getState(uid);
  const isNewUser = s.lifetimeMints < NEW_USER_MINT_THRESHOLD;
  const cap = isNewUser ? NEW_USER_DAILY_CAP : DAILY_MINT_CAP;
  return {
    dailyMints: s.dailyMints,
    dailyCap: cap,
    lifetimeMints: s.lifetimeMints,
    isNewUser,
    remainingToday: Math.max(0, cap - s.dailyMints),
  };
}

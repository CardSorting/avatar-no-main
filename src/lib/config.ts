import path from "node:path";

/**
 * Filesystem + runtime configuration.
 *
 * Environment variables are documented in .env.example. The gacha catalog
 * content lives in collection/gacha.
 */

const REPO_ROOT = process.cwd();

/** Root of the gacha content catalog (Catalog.gacha_dir/0). */
export const GACHA_DIR = path.join(REPO_ROOT, "collection", "gacha");

/**
 * Runtime data dir for mutable gacha state (stock.json, watchlist.json).
 * Defaults to .tmp/gacha for local development.
 */
export const GACHA_DATA_DIR =
  process.env.GACHA_DATA_DIR ?? path.join(REPO_ROOT, ".tmp", "gacha");

/** Dev file-backed credit ledger dir. */
export const LEDGER_DATA_DIR =
  process.env.LEDGER_DATA_DIR ?? path.join(REPO_ROOT, ".tmp", "ledger");

export const STOCK_PATH = path.join(GACHA_DATA_DIR, "stock.json");
export const WATCHLIST_PATH = path.join(GACHA_DATA_DIR, "watchlist.json");

/** Default image-gen model (index.json "model"). */
export const DEFAULT_MODEL = "google/gemini-2.5-flash-image";

export const config = {
  openRouterApiKey: process.env.OPENROUTER_API_KEY ?? "",
  subscriptionTier: process.env.AVATAR_SUBSCRIPTION_TIER ?? "studio",
  verifyFirebaseSignature: process.env.VERIFY_FIREBASE_SIGNATURE !== "false",
  firebase: {
    apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY ?? "",
    authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN ?? "",
    projectId:
      process.env.FIREBASE_PROJECT_ID ?? process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ?? "",
    storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET ?? "",
    messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID ?? "",
    appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID ?? "",
  },
} as const;

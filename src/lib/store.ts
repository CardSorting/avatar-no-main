import { ensureLedgerHydrated, flushLedger } from "./credits/journal";
import { ensureRegistryHydrated, flushRegistry } from "./gacha/registry";
import { ensureStockHydrated, flushStock } from "./gacha/stock";
import { ensureMarketplaceHydrated, flushMarketplace } from "./marketplace/store";
import { ensurePriceHistoryHydrated, flushPriceHistory } from "./marketplace/price-history";
import { ensureSavedListingsHydrated, flushSavedListings } from "./marketplace/saved-listings";
import { ensureWelfareHydrated, flushWelfare } from "./gacha/welfare";
import { storeBackend } from "./firestore/admin";

/**
 * Unified persistence orchestration.
 *
 * Selects the backend like Elixir's Store.impl() (STORE_BACKEND=firestore vs the
 * default file/in-memory dev stores), and exposes two lifecycle hooks for API
 * routes:
 *
 *   - ensureHydrated(): load durable state from Firestore on cold start (no-op
 *     in file mode). Call at the top of any route that reads/writes domain state.
 *   - flushStores(): await all pending Firestore write-throughs (no-op in file
 *     mode). Call before responding to a MUTATION so the change is durable
 *     before it is acknowledged.
 *
 * In file mode both are effectively free, so calling them unconditionally keeps
 * the route code identical across environments.
 */

let hydrateOnce: Promise<void> | null = null;

export async function ensureHydrated(): Promise<void> {
  if (storeBackend() !== "firestore") return;
  if (!hydrateOnce) {
    hydrateOnce = Promise.all([
      ensureLedgerHydrated(),
      ensureRegistryHydrated(),
      ensureStockHydrated(),
      ensureMarketplaceHydrated(),
      ensurePriceHistoryHydrated(),
      ensureSavedListingsHydrated(),
      ensureWelfareHydrated(),
    ]).then(() => undefined);
  }
  await hydrateOnce;
}

export async function flushStores(): Promise<void> {
  if (storeBackend() !== "firestore") return;
  await Promise.all([
    flushLedger(),
    flushRegistry(),
    flushStock(),
    flushMarketplace(),
    flushPriceHistory(),
    flushSavedListings(),
    flushWelfare(),
  ]);
}

export { storeBackend };

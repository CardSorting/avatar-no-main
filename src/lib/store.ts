import { ensureLedgerHydrated, flushLedger } from "./credits/journal";
import { ensureRegistryHydrated, flushRegistry } from "./gacha/registry";
import { ensureStockHydrated, flushStock } from "./gacha/stock";
import { ensureMarketplaceHydrated, flushMarketplace } from "./marketplace/store";
import { ensurePriceHistoryHydrated, flushPriceHistory } from "./marketplace/price-history";
import { ensureSavedListingsHydrated, flushSavedListings } from "./marketplace/saved-listings";
import { ensureWelfareHydrated, flushWelfare } from "./gacha/welfare";
import { recoverActiveBatches, flushBatches } from "./batches/orchestration";
import { ensureLegacyBatchesHydrated, recoverLegacyBatches, flushLegacyBatches } from "./batches";
import { storeBackend } from "./firestore/admin";

/**
 * Unified persistence orchestration.
 *
 * Selects the backend like Elixir's Store.impl() (STORE_BACKEND=firestore vs the
 * default file/in-memory dev stores), and exposes two lifecycle hooks for API
 * routes:
 *
 *   - ensureHydrated(): load durable state from Firestore on cold start (no-op
 *     in file mode), then run one-shot batch crash recovery (BOTH backends —
 *     batches persist to file or Firestore and are replayed after a restart).
 *     Call at the top of any route that reads/writes domain state.
 *   - flushStores(): await all pending Firestore write-throughs (no-op in file
 *     mode). Call before responding to a MUTATION so the change is durable
 *     before it is acknowledged.
 *
 * In file mode the Firestore hydration is free; batch recovery still runs so a
 * dev/server restart resumes unfinished batches from batches.json.
 */

let hydrateOnce: Promise<void> | null = null;
let recoverOnce: Promise<void> | null = null;

export async function ensureHydrated(): Promise<void> {
  if (storeBackend() === "firestore" && !hydrateOnce) {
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
  if (hydrateOnce) await hydrateOnce;

  // Batch crash recovery runs once per process, in both backends, after any
  // Firestore hydration so persisted batches/jobs are present.
  if (!recoverOnce) {
    recoverOnce = (async () => {
      // Hydrate and recover legacy (single-job forge) batches
      await ensureLegacyBatchesHydrated();
      const legacyStats = await recoverLegacyBatches();
      if (legacyStats.recovered || legacyStats.finalized) {
        console.info(`[recovery] legacy batches recovered=${legacyStats.recovered} finalized=${legacyStats.finalized}`);
      }

      // Recover orchestration batches
      const stats = await recoverActiveBatches();
      if (stats.recovered || stats.finalized) {
        console.info(`[recovery] batches recovered=${stats.recovered} finalized=${stats.finalized}`);
      }
    })().catch((e) => console.error("[recovery] batch recovery failed:", e));
  }
  await recoverOnce;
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
    flushBatches(),
    flushLegacyBatches(),
  ]);
}

export { storeBackend };

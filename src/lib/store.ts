import { ensureLedgerHydrated, flushLedger } from "./credits/journal";
import { ensureRegistryHydrated, flushRegistry } from "./gacha/registry";
import { ensureStockHydrated, flushStock } from "./gacha/stock";
import { ensureMarketplaceHydrated, flushMarketplace } from "./marketplace/store";
import { ensurePriceHistoryHydrated, flushPriceHistory } from "./marketplace/price-history";
import { ensureSavedListingsHydrated, flushSavedListings } from "./marketplace/saved-listings";
import { ensureWelfareHydrated, flushWelfare } from "./gacha/welfare";
import { recoverActiveBatches, flushBatches } from "./batches/orchestration";
import { ensureStudioHydrated, flushStudio } from "./studio/store";
import { ensureMintHistoryHydrated, flushMintHistory } from "./studio/mint-history";
import { ensureStudioLikesHydrated, flushStudioLikes } from "./studio/likes";
import { ensureStudioWelfareHydrated, flushStudioWelfare } from "./studio/welfare";
import { storeBackend } from "./db/pool";

/**
 * Unified persistence orchestration.
 *
 * Selects the backend like Elixir's Store.impl() (STORE_BACKEND=postgres vs the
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
  if (storeBackend() === "postgres") {
    if (!hydrateOnce) {
      hydrateOnce = Promise.all([
        ensureLedgerHydrated(),
        ensureRegistryHydrated(),
        ensureStockHydrated(),
        ensureMarketplaceHydrated(),
        ensurePriceHistoryHydrated(),
        ensureSavedListingsHydrated(),
        ensureWelfareHydrated(),
        ensureStudioHydrated(),
        ensureMintHistoryHydrated(),
        ensureStudioLikesHydrated(),
        ensureStudioWelfareHydrated(),
      ]).then(() => undefined);
    }
    await hydrateOnce;
    // Other replicas may have extended the ledger since this process started.
    await ensureLedgerHydrated();
  }

  // Batch crash recovery runs once per process, in both backends, after any
  // Firestore hydration so persisted batches/jobs are present.
  // We launch it in the background to avoid blocking HTTP request responses
  // and page transitions on general page loads.
  if (!recoverOnce) {
    recoverOnce = (async () => {
      // Recover orchestration batches (including legacy/gacha pull batches mapped to orchestration)
      const stats = await recoverActiveBatches();
      if (stats.recovered || stats.finalized) {
        console.info(`[recovery] batches recovered=${stats.recovered} finalized=${stats.finalized}`);
      }
    })().catch((e) => console.error("[recovery] batch recovery failed:", e));
  }
}

/** Guarantees that batch recovery has completed before performing batch management operations. */
export async function ensureBatchesRecovered(): Promise<void> {
  await ensureHydrated();
  if (recoverOnce) await recoverOnce;
}

export async function flushStores(): Promise<void> {
  if (storeBackend() !== "postgres") return;
  await Promise.all([
    flushLedger(),
    flushRegistry(),
    flushStock(),
    flushMarketplace(),
    flushPriceHistory(),
    flushSavedListings(),
    flushWelfare(),
    flushBatches(),
    flushStudio(),
    flushMintHistory(),
    flushStudioLikes(),
    flushStudioWelfare(),
  ]);
}

export { storeBackend };

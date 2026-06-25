/**
 * Verifies price history, saved listings, and auto-settlement.
 * Exercises: a real pull→list→bid→auto-settle flow against a temp data dir,
 * price-history snapshot on sale, saved toggle/list, and settleDueAuctions.
 *
 * Run: OPENROUTER_MOCK=1 npx tsx scripts/verify-marketplace-extras.mts
 */
import os from "node:os";
import path from "node:path";
import fs from "node:fs";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "galx-mkx-"));
process.env.GACHA_DATA_DIR = tmp;
process.env.LEDGER_DATA_DIR = tmp;
process.env.GENERATED_DIR = path.join(tmp, "generated");
process.env.OPENROUTER_MOCK = "1";
process.env.INITIAL_CREDITS = "1000000";
process.env.CREDITS_LIMIT = "1000000";

const credits = await import("../src/lib/credits/index.ts");
const pull = await import("../src/lib/gacha/pull.ts");
const market = await import("../src/lib/marketplace/index.ts");
const orch = await import("../src/lib/batches/orchestration/index.ts");

function assert(cond: boolean, msg: string) {
  if (!cond) {
    console.error("FAIL:", msg);
    process.exit(1);
  }
  console.log("ok  -", msg);
}

const SELLER = "mkx_seller";
const BIDDER = "mkx_bidder";
credits.getUserCredits(SELLER);
credits.getUserCredits(BIDDER);

// Mint a collected instance for the seller.
const r = pull.createPull(SELLER);
assert(r.ok, "forge pull succeeded");
if (!r.ok) process.exit(1);
{
  let ok = false;
  for (let i = 0; i < 50; i++) {
    const b = orch.getBatch(r.batch.id);
    if (b && (b.status === "completed" || b.status === "failed")) {
      ok = b.status === "completed";
      break;
    }
    await new Promise((res) => setTimeout(res, 50));
  }
  assert(ok, "generation finalized");
}
const collectibleId = r.pull.collectibleId;
const characterId = r.pull.characterId;

// List with a 1-second duration so it ends quickly.
const created = market.createAuction(SELLER, { collectibleId, startPrice: 300, durationSeconds: 1 });
assert(created.ok, "auction created");
if (!created.ok) process.exit(1);
const auctionId = (created.value as { id: string }).id;

// --- saved listings ---
assert(market.savedListing(BIDDER, characterId, auctionId) === false, "listing not saved initially");
const t1 = market.toggleSavedListing(BIDDER, characterId, auctionId);
assert(t1.saved === true, "toggle saves the listing");
assert(market.savedListing(BIDDER, characterId, auctionId) === true, "savedListing reflects saved state");
const savedList = market.listSavedAuctions(BIDDER);
assert(savedList.length === 1 && (savedList[0] as { id: string }).id === auctionId, "saved auction appears in my-saved");
const t2 = market.toggleSavedListing(BIDDER, characterId, auctionId);
assert(t2.saved === false, "toggle again unsaves");
assert(market.listSavedAuctions(BIDDER).length === 0, "unsaved listing removed from my-saved");
// Re-save so we can confirm settled listings drop out of the active saved list.
market.toggleSavedListing(BIDDER, characterId, auctionId);

// --- bid then auto-settle ---
const bid = market.placeBid(BIDDER, characterId, auctionId, 500);
assert(bid.ok, "bid accepted");

// price history empty until settled.
assert(market.characterPriceHistory(characterId).length === 0, "no price history before settle");

// Wait for the auction to end, then auto-settle the due batch.
await new Promise((res) => setTimeout(res, 1100));
const swept = market.settleDueAuctions();
assert(swept.settled === 1, `settleDueAuctions closed the due auction (settled=${swept.settled})`);

// --- price history recorded on the sale ---
const history = market.characterPriceHistory(characterId) as Array<{
  auctionId: string;
  salePrice: number;
  salePriceLabel: string;
  soldAtLabel: string;
}>;
assert(history.length === 1, "one price-history entry after settle");
assert(history[0].auctionId === auctionId && history[0].salePrice === 500, "price-history records the sale price");
assert(typeof history[0].salePriceLabel === "string" && history[0].soldAtLabel.length > 0, "price-history entry has labels");

// idempotent: settling again does nothing, no duplicate history.
const again = market.settleDueAuctions();
assert(again.settled === 0, "no due auctions remain");
assert(market.characterPriceHistory(characterId).length === 1, "price history not duplicated");

// settled (no longer active) listing drops out of the saved active list.
assert(market.listSavedAuctions(BIDDER).length === 0, "settled listing removed from active saved list");

// ownership transferred to the buyer.
const sellable = market.listSellable(BIDDER);
assert(sellable.some((s) => (s as { collectibleId: string }).collectibleId === collectibleId), "buyer now owns the collectible");

console.log("\nALL MARKETPLACE-EXTRAS CHECKS PASSED — temp dir:", tmp);
fs.rmSync(tmp, { recursive: true, force: true });

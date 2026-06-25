/**
 * End-to-end verification of the ported ledger + marketplace slice.
 * Runs the compiled domain logic directly (no HTTP server) against a temp data
 * dir so it never touches real state. Exercises:
 *   - double-entry ledger: grant, spend, hash-chain verify
 *   - forge pull: claim instance + charge credits
 *   - marketplace: create auction, bid (escrow), outbid refund, settle, transfer
 *
 * Run with: npx tsx scripts/verify-marketplace.mts   (tsx installed ad hoc)
 */
import os from "node:os";
import path from "node:path";
import fs from "node:fs";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "galx-verify-"));
process.env.GACHA_DATA_DIR = tmp;
process.env.LEDGER_DATA_DIR = tmp;
process.env.INITIAL_CREDITS = "1000000";
process.env.FORGE_PACK_COST = "200";

const credits = await import("../src/lib/credits/index.ts");
const journal = await import("../src/lib/credits/journal.ts");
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

const SELLER = "seller_uid_1";
const BIDDER_A = "bidder_uid_a";
const BIDDER_B = "bidder_uid_b";

// 1. Initial grants
assert(credits.getUserCredits(SELLER).creditsRemaining === 1_000_000, "seller granted 1,000,000 on first touch");
assert(credits.getUserCredits(BIDDER_A).creditsRemaining === 1_000_000, "bidder A granted initial credits");
credits.getUserCredits(BIDDER_B);

// 2. Forge pull for the seller -> charges the model-priced pack cost, mints a
//    collected instance. Pack cost is Avatar.credit_cost("generate") = 10.
const PACK_COST = pull.packCost();
const r = pull.createPull(SELLER);
assert(r.ok, "forge pull succeeded");
if (!r.ok) process.exit(1);
assert(r.creditsRemaining === 1_000_000 - PACK_COST, `seller charged ${PACK_COST} credits for the pull`);
const collectibleId = r.pull.collectibleId;
const characterId = r.pull.characterId;
assert(typeof collectibleId === "string" && collectibleId.startsWith("inst_"), "instance minted");

// Wait for the async (mock) generation to finalize the instance to collected.
{
  const batchId = r.batch.id;
  let ok = false;
  for (let i = 0; i < 50; i++) {
    const b = orch.getBatch(batchId);
    if (b && (b.status === "completed" || b.status === "failed")) {
      ok = b.status === "completed";
      break;
    }
    await new Promise((res) => setTimeout(res, 50));
  }
  assert(ok, "pull generation finalized (mock)");
}

// 3. Seller lists it
const created = market.createAuction(SELLER, { collectibleId, startPrice: 500, durationSeconds: 1 });
assert(created.ok, "auction created");
if (!created.ok) process.exit(1);
const auctionId = (created.value as { id: string }).id;

// 4. Bidder A bids 500 -> escrows 500 from A
const bidA = market.placeBid(BIDDER_A, characterId, auctionId, 500);
assert(bidA.ok, "bidder A bid 500 accepted");
assert(credits.getUserCredits(BIDDER_A).creditsRemaining === 1_000_000 - 500, "bidder A escrowed 500");

// 5. Bidder B outbids at 600 -> A refunded, B escrows 600
const bidB = market.placeBid(BIDDER_B, characterId, auctionId, 600);
assert(bidB.ok, "bidder B outbid at 600 accepted");
assert(credits.getUserCredits(BIDDER_A).creditsRemaining === 1_000_000, "bidder A fully refunded after being outbid");
assert(credits.getUserCredits(BIDDER_B).creditsRemaining === 1_000_000 - 600, "bidder B escrowed 600");

// 6. Seller cannot bid on own auction; low bids rejected
assert(!market.placeBid(SELLER, characterId, auctionId, 700).ok, "seller blocked from bidding on own auction");
assert(!market.placeBid(BIDDER_A, characterId, auctionId, 550).ok, "below-minimum bid rejected");

// 7. Wait for the 1s auction to end, then settle
await new Promise((res) => setTimeout(res, 1100));
const settled = market.settleAuction(characterId, auctionId);
assert(settled.ok, "auction settled after end time");
if (!settled.ok) process.exit(1);
assert((settled.value as { status: string }).status === "sold", "auction marked sold");

// 8. Credits: seller receives 600, buyer keeps escrow spent, ownership transferred
const sellerFinal = credits.getUserCredits(SELLER).creditsRemaining;
assert(sellerFinal === 1_000_000 - PACK_COST + 600, `seller received sale proceeds (got ${sellerFinal})`);
const buyerPurchases = market.listBuyerPurchases(BIDDER_B);
assert(buyerPurchases.length === 1, "auction appears in buyer's purchases");
const sellerSales = market.listSellerSales(SELLER);
assert(sellerSales.length === 1, "auction appears in seller's sales");

// 9. Ledger integrity: hash-chain + balanced postings verify
const verified = journal.verify();
assert(verified.ok, "ledger hash-chain + balances verify");

// 10. Conservation: sum of all balances is zero (issuance is negative)
const status = journal.status();
assert(status.integrity === "ok", "ledger status integrity ok");

console.log("\nALL CHECKS PASSED — temp dir:", tmp);
fs.rmSync(tmp, { recursive: true, force: true });

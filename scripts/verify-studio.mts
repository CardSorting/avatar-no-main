/**
 * Studio domain verification — bonding curve, publish, mint/sell CAS, likes, discovery,
 * async mint E2E (mock generation), marketplace listing.
 * Run: npx tsx scripts/verify-studio.mts
 */
import os from "node:os";
import path from "node:path";
import fs from "node:fs";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "galx-studio-verify-"));
process.env.GACHA_DATA_DIR = tmp;
process.env.LEDGER_DATA_DIR = tmp;
process.env.INITIAL_CREDITS = "100000";
process.env.STUDIO_SHARES_CAP = "10";
process.env.OPENROUTER_MOCK = "1";

const credits = await import("../src/lib/credits/index.ts");
const curve = await import("../src/lib/studio/bonding-curve.ts");
const studio = await import("../src/lib/studio/index.ts");
const store = await import("../src/lib/studio/store.ts");
const { reserveMintSlot, reserveSellBackSlot } = await import("../src/lib/studio/firestore-mint.ts");
const likes = await import("../src/lib/studio/likes.ts");
const discovery = await import("../src/lib/studio/discovery.ts");
const orch = await import("../src/lib/batches/orchestration/index.ts");
const market = await import("../src/lib/marketplace/index.ts");
const engine = await import("../src/lib/batches/orchestration/engine.ts");

const MOCK_PNG =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

function assert(cond: boolean, msg: string) {
  if (!cond) {
    console.error("FAIL:", msg);
    process.exit(1);
  }
  console.log("ok  -", msg);
}

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

function seedStyledAvatar(id: string, userId: string) {
  store.createStudioAvatar({
    id,
    userId,
    kind: "styled",
    imageUrl: MOCK_PNG,
    parentId: "sav_head",
    recipe: {
      background: { description: "soft gradient" },
      costume_visible_region_only: { description: "anime style" },
      facial_expression: { description: "confident smile" },
    },
    customization: {
      artStyleId: "anime",
      compositionId: "headshot",
      backgroundId: "gradient",
      expressionId: "confident",
    },
    createdAt: new Date().toISOString(),
  });
}

const CREATOR = "creator_1";
const BUYER = "buyer_1";

assert(curve.mintPriceAt(0) >= 1, "mint price positive at supply 0");
assert(curve.shareSellQuote(100) === 85, "sell quote is 85% of mint price");

// --- Collection A: CAS + likes ---
seedStyledAvatar("sav_test01", CREATOR);
const published = studio.publishCreatorCollection(
  CREATOR,
  "sav_test01",
  { title: "Test Collection", subtitle: "Verify", tags: ["test"] },
  { name: "Creator One", avatar: null },
);
assert(published.ok, "collection published");
if (!published.ok) process.exit(1);
const collectionId = published.value.id;

assert(discovery.getDiscoveryByStudioId(collectionId) != null, "discovery entry created on publish");

credits.getUserCredits(BUYER);
const reserve = await reserveMintSlot(collectionId);
assert(reserve.ok, "mint slot reserved");
if (!reserve.ok) process.exit(1);

const shareId = `csh_${collectionId.slice(5)}test`;
store.createCreatorShare({
  id: shareId,
  collectionId,
  ownerId: BUYER,
  mintPrice: reserve.price,
  variantImageUrl: "https://example.com/variant.png",
  shareIndex: reserve.shareIndex,
  status: "collected",
  batchId: null,
  requestId: "req_test",
  sellRequestId: null,
  soldBack: false,
  soldBackAt: null,
  soldBackPrice: null,
  createdAt: new Date().toISOString(),
});

const sellReserve = await reserveSellBackSlot(shareId, BUYER, "sell_req_1");
assert(sellReserve.ok, "sell-back slot reserved");
if (!sellReserve.ok) process.exit(1);
assert(sellReserve.sellPrice === curve.shareSellQuote(reserve.price), "sell price matches quote");

const like = likes.toggleCollectionLike(BUYER, collectionId);
assert(like.ok && like.liked && like.likesCount === 1, "like toggled on");
const unlike = likes.toggleCollectionLike(BUYER, collectionId);
assert(unlike.ok && !unlike.liked && unlike.likesCount === 0, "like toggled off");

// --- Collection B: async mint E2E + marketplace ---
seedStyledAvatar("sav_test02", CREATOR);
const publishedB = studio.publishCreatorCollection(
  CREATOR,
  "sav_test02",
  { title: "Mint E2E", subtitle: "Batch", tags: ["e2e"] },
  { name: "Creator One", avatar: null },
);
assert(publishedB.ok, "second collection published");
if (!publishedB.ok) process.exit(1);
const collectionB = publishedB.value.id;

credits.getUserCredits(BUYER);
const mintRes = await studio.mintCollectionShare(BUYER, collectionB, "mint_e2e_1", {
  name: "Buyer",
});
assert(mintRes.ok, "async mint started");
if (!mintRes.ok) process.exit(1);

const batchId = mintRes.value.batch.id;
let finalized = false;
for (let i = 0; i < 120; i++) {
  await engine.drain();
  const batch = orch.getBatch(batchId);
  const share = store.getCreatorShare(mintRes.value.share.id);
  if (share?.status === "collected") {
    finalized = true;
    break;
  }
  if (batch?.status === "failed") break;
  await sleep(25);
}
assert(finalized, "async mint batch completed (mock)");

const mintedShare = store.getCreatorShare(mintRes.value.share.id);
assert(mintedShare?.status === "collected", "share finalized to collected");
assert(mintedShare?.variantImageUrl != null, "variant image stored");

const welfare = await import("../src/lib/studio/welfare.ts");
welfare.recordStudioMint(BUYER);

const listed = market.createAuction(BUYER, {
  collectibleId: mintRes.value.share.id,
  startPrice: 100,
  durationSeconds: 3600,
});
assert(listed.ok, "studio share listed on marketplace");
if (!listed.ok) process.exit(1);

const sellable = market.listSellable(BUYER);
assert(sellable.length === 0, "listed share excluded from sellable");

const sellBlocked = await studio.sellCollectionShare(BUYER, mintRes.value.share.id, "sell_blocked");
assert(!sellBlocked.ok && sellBlocked.error === "share_listed_on_marketplace", "sell blocked while listed");

assert(welfare.checkStudioMintWelfare(BUYER).ok, "welfare allows mint after one record");
for (let i = 0; i < 5; i++) welfare.recordStudioMint("new_user_1");
assert(!welfare.checkStudioMintWelfare("new_user_1").ok, "new user cap enforced");

console.log("\nAll studio checks passed.");

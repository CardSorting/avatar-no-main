import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const root = fs.mkdtempSync(path.join(os.tmpdir(), "galx-wallet-"));
process.env.STORE_BACKEND = "file";
process.env.LEDGER_DATA_DIR = root;
process.env.INITIAL_CREDITS = "30";
process.env.CREDITS_LIMIT = "1000000";
process.env.DRIP_AMOUNT = "20";
process.env.DRIP_CAP = "50";
process.env.DRIP_INTERVAL_SECONDS = "18000";

try {
  const credits = await import("../src/lib/credits/index.ts");
  const journal = await import("../src/lib/credits/journal.ts");

  journal.reset();

  const untouched = credits.getUserCredits("wallet-user");
  assert.equal(untouched.creditsRemaining, 30, "a new wallet exposes its welcome balance");
  assert.ok(untouched.serverTime > 0, "wallet snapshots include server time for cooldown alignment");
  assert.equal(journal.listEntries().length, 0, "reading a wallet does not mutate the ledger");

  const provisioned = credits.ensureUserCredits("spendable-welcome-user");
  assert.equal(provisioned.ok, true, "mutating domains can provision the displayed welcome balance");
  assert.equal(
    journal.balance("user:spendable-welcome-user"),
    credits.getUserCredits("spendable-welcome-user").creditsRemaining,
    "displayed and spendable balances agree after provisioning",
  );

  const claim = credits.claimDrip("wallet-user", "claim-one");
  if (!claim.ok) throw new Error(`the first refill failed: ${claim.error}`);
  assert.equal(claim.ok, true, "the first refill is available");
  assert.equal(claim.value.creditsAdded, 20);
  assert.equal(claim.value.creditsRemaining, 50);
  assert.deepEqual(
    journal.listEntries({ account: "user:wallet-user" }).map((entry) => entry.type),
    ["grant", "drip"],
  );

  const duplicateClaim = credits.claimDrip("wallet-user", "claim-one");
  if (!duplicateClaim.ok) throw new Error(`a retried claim failed: ${duplicateClaim.error}`);
  assert.equal(duplicateClaim.ok, true, "a retried claim replays its original success");
  assert.equal(duplicateClaim.value.duplicate, true);
  assert.equal(duplicateClaim.value.creditsRemaining, 50);

  const spend = credits.spendCredits("wallet-user", 10, {
    requestId: "wallet-spend",
    action: "wallet_verification",
  });
  assert.equal(spend.ok, true);
  assert.equal(credits.getUserCredits("wallet-user").creditsRemaining, 40);

  const payout = credits.payoutFromRevenue("creator-user", 5, {
    txId: "wallet-payout",
    reason: "wallet_verification",
  });
  assert.equal(payout.ok, true, "creator payouts are accepted ledger transactions");

  const collect = credits.collectFromUser("creator-user", 2, {
    txId: "wallet-collect",
    reason: "wallet_verification",
  });
  assert.equal(collect.ok, true, "creator clawbacks are accepted ledger transactions");

  const partialPayout = credits.payoutFromRevenue("partial-user", 19, {
    txId: "wallet-partial-payout",
    reason: "wallet_verification",
  });
  assert.equal(partialPayout.ok, true);
  const partialClaim = credits.claimDrip("partial-user", "partial-claim");
  if (!partialClaim.ok) throw new Error(`partial refill failed: ${partialClaim.error}`);
  assert.equal(partialClaim.ok, true, "a refill can top up the remaining tank capacity");
  assert.equal(partialClaim.value.creditsAdded, 1, "partial refill reports the exact granted amount");

  credits.ensureUserCredits("self-raise-user");
  const lowerSelfRaiseBalance = credits.spendCredits("self-raise-user", 24, {
    requestId: "self-raise-balance",
    action: "wallet_verification",
  });
  assert.equal(lowerSelfRaiseBalance.ok, true);
  const selfRaise = credits.escrowMarketplaceBid(
    "self-raise-user",
    "auc_test",
    1,
    15,
    "self-raise-user",
    10,
  );
  assert.equal(selfRaise.ok, true, "self-raising a bid via escrowMarketplaceBid succeeds");
  assert.equal(journal.balance("user:self-raise-user"), 1);

  // Settle marketplace sale test
  credits.ensureUserCredits("seller-user");
  credits.ensureUserCredits("buyer-user");
  credits.ensureUserCredits("creator-royalty-user");
  const sale = credits.settleMarketplaceSale("auc_test", "seller-user", "buyer-user", 100, 5, "creator-royalty-user");
  assert.equal(sale.ok, true, "settling marketplace sale transfers funds from revenue to seller and creator");
  assert.equal(journal.balance("user:seller-user"), 125, "seller gets 95 (100 - 5 royalty) + 30 starting balance");
  assert.equal(journal.balance("user:creator-royalty-user"), 35, "creator gets 5 royalty + 30 starting balance");

  // Deterministic spend & refund txId test
  const detSpend1 = credits.spendCredits("wallet-user", 2, { requestId: "det_test", action: "det_test" });
  const detSpend2 = credits.spendCredits("wallet-user", 2, { requestId: "det_test", action: "det_test" });
  assert.equal(detSpend1.ok, true);
  assert.equal(detSpend2.ok, true);
  assert.equal(detSpend2.value.duplicate, true, "subsequent spend calls with identical requestId yield deterministic duplicate txId");

  const activity = credits.getUserCredits("wallet-user").recentActivity;
  assert.ok(activity.some((entry) => entry.label === "Forge pull" || entry.label === "Credits used"), "wallet activity includes spends");

  const retiredPurchase = journal.record(
    "retired-purchase",
    "purchase",
    [
      { account: "sys:issuance", amount: -1 },
      { account: "user:wallet-user", amount: 1 },
    ],
  );
  assert.deepEqual(retiredPurchase, { ok: false, error: "invalid_type" }, "new paid-credit entries stay disabled");
  assert.deepEqual(journal.verify(), { ok: true });

  console.info("wallet verification passed");
} finally {
  fs.rmSync(root, { recursive: true, force: true });
}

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
  assert.equal(claim.ok, true, "the first refill is available");
  if (!claim.ok) throw new Error(claim.error);
  assert.equal(claim.value.creditsAdded, 20);
  assert.equal(claim.value.creditsRemaining, 50);
  assert.deepEqual(
    journal.listEntries({ account: "user:wallet-user" }).map((entry) => entry.type),
    ["grant", "drip"],
  );

  const duplicateClaim = credits.claimDrip("wallet-user", "claim-one");
  assert.equal(duplicateClaim.ok, true, "a retried claim replays its original success");
  if (!duplicateClaim.ok) throw new Error(duplicateClaim.error);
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
  assert.equal(partialClaim.ok, true, "a refill can top up the remaining tank capacity");
  if (!partialClaim.ok) throw new Error(partialClaim.error);
  assert.equal(partialClaim.value.creditsAdded, 1, "partial refill reports the exact granted amount");

  credits.ensureUserCredits("self-raise-user");
  const lowerSelfRaiseBalance = credits.spendCredits("self-raise-user", 24, {
    requestId: "self-raise-balance",
    action: "wallet_verification",
  });
  assert.equal(lowerSelfRaiseBalance.ok, true);
  const selfRaise = journal.record(
    "self-raise-net-movement",
    "marketplace_bid",
    [
      { account: "user:self-raise-user", amount: -15 },
      { account: "user:self-raise-user", amount: 10 },
      { account: "sys:revenue", amount: 5 },
    ],
  );
  assert.equal(selfRaise.ok, true, "self-raising a bid checks the net escrow increase");
  assert.equal(journal.balance("user:self-raise-user"), 1);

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

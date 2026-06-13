/**
 * Backward-compatibility shim.
 *
 * The credit system has been upgraded to a full cryptographic double-entry
 * ledger in src/lib/credits/index.ts (+ entry.ts, journal.ts, accounts.ts),
 * porting backend/lib/avatar_backend/ledger/*.ex and ledger_credits.ex.
 *
 * This file preserves the original simple call sites
 * (getUserCredits/spendCredits/refundCredits) by delegating to the new ledger,
 * so existing imports keep working. Prefer importing from "@/lib/credits"
 * directly in new code.
 */
import {
  getUserCredits as ledgerGetUserCredits,
  spendCredits as ledgerSpend,
  refundCredits as ledgerRefund,
} from "./index";

export function getUserCredits(uid: string): { creditsRemaining: number } {
  return { creditsRemaining: ledgerGetUserCredits(uid).creditsRemaining };
}

export function spendCredits(uid: string, amount: number): boolean {
  return ledgerSpend(uid, amount, { action: "forge_pull" }).ok;
}

export function refundCredits(uid: string, amount: number): void {
  ledgerRefund(uid, amount);
}

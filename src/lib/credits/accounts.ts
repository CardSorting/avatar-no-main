/**
 * Account naming for the double-entry credit ledger.
 * Port of backend/lib/avatar_backend/ledger/accounts.ex.
 *
 * User wallets are liability accounts (`user:{uid}`). System accounts track
 * issuance (minting) and consumed/held credits (revenue).
 */

export const ISSUANCE = "sys:issuance";
export const REVENUE = "sys:revenue";

export function userAccount(uid: string): string {
  if (!uid) throw new Error("uid required");
  return `user:${uid}`;
}

export function isUserAccount(account: string): boolean {
  return account.startsWith("user:") && account.length > "user:".length;
}

export function isSystemAccount(account: string): boolean {
  return account === ISSUANCE || account === REVENUE;
}

export function isValidAccount(account: string): boolean {
  return typeof account === "string" && (isUserAccount(account) || isSystemAccount(account));
}

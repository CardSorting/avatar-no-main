import { getLoginLockDelay, recordFailedLogin, recordSuccessfulLogin } from "../db/user-store";

/** Credential-attempt helpers kept separate from the Auth.js configuration. */
export const loginLock = {
  check: getLoginLockDelay,
  fail: recordFailedLogin,
  clear: recordSuccessfulLogin,
};

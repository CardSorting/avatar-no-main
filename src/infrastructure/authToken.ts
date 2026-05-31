/**
 * Fresh Firebase ID tokens for backend API calls.
 */
import { User, getIdToken } from 'firebase/auth';
import { auth } from './firebase';

const TOKEN_REFRESH_BUFFER_MS = 60_000;

export function requireAuthUser(user?: User | null): User {
  const activeUser = user ?? auth.currentUser;
  if (!activeUser) {
    throw new Error('You must be signed in before using this feature.');
  }
  if (activeUser.isAnonymous) {
    throw new Error('Anonymous sign-in is not supported. Use email or Google sign-in.');
  }
  return activeUser;
}

export async function getFreshIdToken(user?: User | null, forceRefresh = false): Promise<string> {
  const activeUser = requireAuthUser(user);

  const tokenResult = await activeUser.getIdTokenResult(forceRefresh);
  if (tokenResult.claims.email_verified === false) {
    throw new Error('Verify your email address before using avatar generation.');
  }

  if (!forceRefresh) {
    const expiresAtMs = new Date(tokenResult.expirationTime).getTime();
    forceRefresh = Date.now() >= expiresAtMs - TOKEN_REFRESH_BUFFER_MS;
  }

  return getIdToken(activeUser, forceRefresh);
}

export function createIdempotencyKey(): string {
  return crypto.randomUUID();
}

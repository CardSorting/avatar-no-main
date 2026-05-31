/**
 * Firebase App Check initialization and token access.
 */
import { FirebaseApp } from 'firebase/app';
import {
  AppCheck,
  ReCaptchaV3Provider,
  getToken,
  initializeAppCheck,
} from 'firebase/app-check';

let appCheckInstance: AppCheck | null = null;

export function initAppCheck(app: FirebaseApp): AppCheck | null {
  if (typeof window === 'undefined' || appCheckInstance) {
    return appCheckInstance;
  }

  const debugToken = process.env.NEXT_PUBLIC_FIREBASE_APP_CHECK_DEBUG_TOKEN;
  if (debugToken && process.env.NODE_ENV !== 'production') {
    (globalThis as typeof globalThis & { FIREBASE_APPCHECK_DEBUG_TOKEN?: string }).FIREBASE_APPCHECK_DEBUG_TOKEN =
      debugToken;
  }

  const siteKey = process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY;
  if (!siteKey && !debugToken) {
    console.warn('App Check is not configured. Set NEXT_PUBLIC_RECAPTCHA_SITE_KEY or a debug token.');
    return null;
  }

  if (!siteKey) {
    return null;
  }

  appCheckInstance = initializeAppCheck(app, {
    provider: new ReCaptchaV3Provider(siteKey),
    isTokenAutoRefreshEnabled: true,
  });

  return appCheckInstance;
}

export async function getAppCheckHeaderToken(): Promise<string | null> {
  if (!appCheckInstance) {
    return null;
  }

  try {
    const result = await getToken(appCheckInstance, false);
    return result.token;
  } catch (error) {
    console.warn('Failed to fetch App Check token:', error);
    return null;
  }
}

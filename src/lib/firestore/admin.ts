import type { App } from "firebase-admin/app";
import type { Firestore } from "firebase-admin/firestore";

/**
 * Firestore admin client (production persistence backend).
 *
 * Replaces backend/lib/avatar_backend/firebase_admin.ex + firestore/rest.ex.
 * The Elixir app hand-rolled service-account JWT signing + Firestore REST; here
 * we use the official firebase-admin SDK, which handles auth (service account
 * JSON, GOOGLE_APPLICATION_CREDENTIALS file, or Application Default Credentials
 * on Cloud Run), transactions, and FieldValue.increment natively.
 *
 * Selection mirrors Elixir's Ledger.Store.impl()/Marketplace.Store.impl():
 *   - Firestore is used when STORE_BACKEND=firestore (and credentials resolve).
 *   - Otherwise the file/in-memory dev stores are used (default).
 *
 * The SDK is imported dynamically so that dev/file mode never loads
 * firebase-admin (keeping cold starts light and avoiding a hard dependency at
 * runtime when Firestore is disabled).
 */

let appPromise: Promise<App> | null = null;
let dbPromise: Promise<Firestore> | null = null;

export function storeBackend(): "firestore" | "file" {
  return process.env.STORE_BACKEND === "firestore" ? "firestore" : "file";
}

/** True when Firestore is the configured persistence backend. */
export function firestoreEnabled(): boolean {
  return storeBackend() === "firestore";
}

function projectId(): string | undefined {
  return (
    process.env.FIREBASE_PROJECT_ID ||
    process.env.GOOGLE_CLOUD_PROJECT ||
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ||
    undefined
  );
}

/**
 * Resolves admin credentials the same way firebase_admin.ex did:
 *   1. FIREBASE_SERVICE_ACCOUNT_JSON (inline JSON)
 *   2. GOOGLE_APPLICATION_CREDENTIALS (file path) — handled by SDK applicationDefault()
 *   3. Application Default Credentials (Cloud Run metadata server)
 */
async function initApp(): Promise<App> {
  const { initializeApp, getApps, getApp, cert, applicationDefault } = await import(
    "firebase-admin/app"
  );

  if (getApps().length) return getApp();

  const inlineJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  const pid = projectId();

  if (inlineJson) {
    const parsed = JSON.parse(inlineJson) as {
      project_id?: string;
      client_email: string;
      private_key: string;
    };
    return initializeApp({
      credential: cert({
        projectId: parsed.project_id ?? pid,
        clientEmail: parsed.client_email,
        privateKey: parsed.private_key.replace(/\\n/g, "\n"),
      }),
      projectId: parsed.project_id ?? pid,
    });
  }

  // GOOGLE_APPLICATION_CREDENTIALS file path or Cloud Run ADC.
  return initializeApp({ credential: applicationDefault(), projectId: pid });
}

/** Returns a memoized Firestore handle. Throws if Firestore is not configured. */
export async function getDb(): Promise<Firestore> {
  if (!firestoreEnabled()) throw new Error("Firestore backend is not enabled (STORE_BACKEND!=firestore)");
  if (!dbPromise) {
    dbPromise = (async () => {
      if (!appPromise) appPromise = initApp();
      const app = await appPromise;
      const { getFirestore } = await import("firebase-admin/firestore");
      return getFirestore(app);
    })();
  }
  return dbPromise;
}

/** FieldValue helper (lazy) for increments in account/stock writes. */
export async function fieldValue() {
  const { FieldValue } = await import("firebase-admin/firestore");
  return FieldValue;
}

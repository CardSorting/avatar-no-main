"use client";

import { initializeApp, getApps, getApp, type FirebaseApp } from "firebase/app";
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut as fbSignOut,
  type Auth,
} from "firebase/auth";

/**
 * Firebase web client (browser sign-in).
 * Mirrors backend/priv/static/assets/firebase_auth.js + the NEXT_PUBLIC_FIREBASE_*
 * config from .env. The app is Google-only (see FirebaseAuth.check_claims which
 * rejects any provider != "google.com").
 */

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

export function firebaseApp(): FirebaseApp {
  return getApps().length ? getApp() : initializeApp(firebaseConfig);
}

export function firebaseAuth(): Auth {
  return getAuth(firebaseApp());
}

/**
 * Runs the Google popup sign-in, then exchanges the resulting ID token for a
 * server session cookie via POST /auth/session (AuthController.create).
 * Returns the uid on success.
 */
export async function signInWithGoogle(): Promise<{ uid: string }> {
  const provider = new GoogleAuthProvider();
  const cred = await signInWithPopup(firebaseAuth(), provider);
  const idToken = await cred.user.getIdToken();

  const res = await fetch("/auth/session", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ idToken }),
  });
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(data.error ?? "Sign-in failed");
  }
  return (await res.json()) as { uid: string };
}

export async function signOut(): Promise<void> {
  await fetch("/auth/session", { method: "DELETE" });
  try {
    await fbSignOut(firebaseAuth());
  } catch {
    /* ignore */
  }
}

"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { BrandLogo } from "@/components/BrandLogo";
import { BRAND } from "@/lib/branding";
import { signInWithGoogle } from "@/lib/firebase/client";

/**
 * Login page. Replaces AvatarBackendWeb.LoginLive (/login).
 * Google-only Firebase sign-in (the backend rejects any other provider).
 */
export default function LoginPage() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleSignIn() {
    setBusy(true);
    setError(null);
    try {
      await signInWithGoogle();
      router.push("/forge");
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Sign-in failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto flex max-w-md flex-col items-center px-4 py-20 text-center">
      <BrandLogo size="lg" showTagline className="mb-8" />
      <h1 className="text-2xl font-semibold">Sign in to {BRAND.name}</h1>
      <p className="mt-2 text-sm text-gray-400">
        Continue with Google to open packs, collect avatars, and trade on the marketplace.
      </p>
      <button
        onClick={handleSignIn}
        disabled={busy}
        className="mt-8 flex w-full items-center justify-center gap-2 rounded-lg bg-white px-4 py-3 font-medium text-gray-900 transition hover:bg-gray-100 disabled:opacity-50"
      >
        {busy ? "Signing in…" : "Continue with Google"}
      </button>
      {error && <p className="mt-4 text-sm text-ur">{error}</p>}
      <p className="mt-6 text-xs text-gray-600">
        Requires NEXT_PUBLIC_FIREBASE_* to be configured. See .env.example.
      </p>
    </div>
  );
}

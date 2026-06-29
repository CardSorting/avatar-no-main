"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import Image from "next/image";
import { BrandLogo } from "@/components/BrandLogo";
import { BRAND } from "@/lib/branding";
import { signInWithGoogle } from "@/lib/firebase/client";

/**
 * Login page. Replaces AvatarBackendWeb.LoginLive (/login).
 * Google-only Firebase sign-in (the backend rejects any other provider).
 * Redesigned to support a modern two-column auth panel.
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
    <div className="flex min-h-screen flex-row bg-ink text-[#e7e7ef]">
      {/* Left Column: Authentic Login Panel */}
      <div className="flex w-full flex-col justify-center px-6 py-12 lg:w-[45%] lg:px-12 xl:w-[40%]">
        <div className="mx-auto w-full max-w-sm">
          {/* Brand & Greetings */}
          <div className="flex flex-col items-center text-center lg:items-start lg:text-left">
            <BrandLogo size="lg" className="mb-8" />
            <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Sign in to {BRAND.name}
            </h1>
            <p className="mt-3 text-sm text-gray-400">
              Continue to open packs, collect avatars, and trade on the marketplace.
            </p>
          </div>

          {/* Action Area */}
          <div className="mt-10">
            <button
              onClick={handleSignIn}
              disabled={busy}
              className="flex w-full items-center justify-center gap-3 rounded-xl bg-white px-4 py-3.5 text-sm font-semibold text-gray-900 shadow-md transition-all hover:bg-gray-100 disabled:opacity-50"
            >
              <svg className="h-5 w-5" viewBox="0 0 24 24" width="24" height="24">
                <path
                  fill="#4285F4"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.56-2.77c-.98.66-2.23 1.06-3.72 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                />
                <path
                  fill="#EA4335"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                />
              </svg>
              {busy ? "Signing in..." : "Continue with Google"}
            </button>

            {error && (
              <div className="mt-4 rounded-xl border border-ur/20 bg-ur/5 p-3.5 text-center text-sm font-medium text-ur">
                {error}
              </div>
            )}
          </div>

          {/* Footer Info */}
          <div className="mt-12 text-center lg:text-left">
            <p className="text-xs text-gray-500">
              Requires <code className="text-gray-400">NEXT_PUBLIC_FIREBASE_*</code> environment variables configured.
            </p>
          </div>
        </div>
      </div>

      {/* Right Column: Cosmic Visual Feature Showcase (Desktop Only) */}
      <div className="relative hidden w-0 flex-1 overflow-hidden bg-radial-gradient lg:flex lg:flex-col lg:items-center lg:justify-center p-12 border-l border-edge bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-indigo-950/20 via-ink to-ink">
        {/* Soft background glows */}
        <div className="absolute top-1/4 left-1/4 h-96 w-96 rounded-full bg-neon/10 blur-3xl" />
        <div className="absolute bottom-1/4 right-1/4 h-96 w-96 rounded-full bg-ssr/5 blur-3xl" />

        {/* Mockup Frame & Content */}
        <div className="relative z-10 w-full max-w-lg flex flex-col items-center">
          {/* Immersive Dashboard Mockup Screen */}
          <div className="relative w-full rounded-2xl border border-white/10 bg-white/[0.02] p-2 shadow-2xl backdrop-blur-md overflow-hidden aspect-square">
            <Image
              src="/auth-mockup.png"
              alt="Holographic AI Card Dashboard"
              fill
              className="rounded-xl object-cover opacity-90 transition-transform duration-700 hover:scale-105"
              priority
            />
          </div>

          {/* Product Pitch */}
          <div className="mt-8 text-center">
            <h2 className="text-xl font-bold text-white tracking-tight">Unlock Cybernetic Avatars</h2>
            <p className="mt-2 text-sm text-gray-400 max-w-sm">
              Forge unique characters, build high-tier collection cases, and dominate decentralized marketplace auctions.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

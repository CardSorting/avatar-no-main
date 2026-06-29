"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import Image from "next/image";
import Link from "@/components/Link";
import { BrandLogo } from "@/components/BrandLogo";
import { BRAND } from "@/lib/branding";
import { signInWithGoogle } from "@/lib/firebase/client";

/**
 * Login page. Replaces AvatarBackendWeb.LoginLive (/login).
 * Google-only Firebase sign-in (the backend rejects any other provider).
 * Swapped layout: Marketing Visual on the Left, Login actions on the Right.
 * Ergonomic, state-of-the-art UX mirroring popular SaaS products.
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
      {/* Left Column: Cosmic Visual Feature Showcase (Desktop Only) */}
      <div className="relative hidden w-0 flex-1 overflow-hidden bg-radial-gradient lg:flex lg:flex-col lg:items-center lg:justify-center p-12 border-r border-edge bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-indigo-950/20 via-ink to-ink">
        {/* Soft background glows */}
        <div className="absolute top-1/4 left-1/4 h-96 w-96 rounded-full bg-neon/10 blur-3xl" />
        <div className="absolute bottom-1/4 right-1/4 h-96 w-96 rounded-full bg-ssr/5 blur-3xl" />

        {/* Mockup Frame & Content */}
        <div className="relative z-10 w-full max-w-lg flex flex-col items-center">
          {/* Immersive Dashboard Mockup Screen */}
          <div className="relative w-full rounded-2xl border border-white/10 bg-white/[0.02] p-2 shadow-2xl backdrop-blur-md overflow-hidden aspect-square">
            {/* Live Indicator overlay */}
            <div className="absolute top-6 left-6 z-20 flex items-center gap-2 rounded-full border border-white/10 bg-ink/80 px-3 py-1 text-[11px] font-semibold tracking-wider text-neon uppercase backdrop-blur-sm">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-neon" />
              Alchemist Engine v2.4
            </div>

            <Image
              src="/auth-mockup.png"
              alt="Holographic AI Card Dashboard"
              fill
              className="rounded-xl object-cover opacity-90 transition-transform duration-700 hover:scale-105"
              priority
            />
          </div>

          {/* Product Pitch & Stats */}
          <div className="mt-8 text-center">
            <h2 className="text-xl font-bold text-white tracking-tight">Unlock Cybernetic Avatars</h2>
            <p className="mt-2 text-sm text-gray-400 max-w-sm mx-auto">
              Forge unique characters, build high-tier collection cases, and dominate decentralized marketplace auctions.
            </p>
            <div className="mt-6 flex justify-center gap-8 border-t border-white/5 pt-6 text-xs text-gray-500">
              <div>
                <span className="block text-sm font-bold text-white">10K+</span>
                Packs Opened
              </div>
              <div className="h-8 w-px bg-white/5" />
              <div>
                <span className="block text-sm font-bold text-white">100%</span>
                Decentralized
              </div>
              <div className="h-8 w-px bg-white/5" />
              <div>
                <span className="block text-sm font-bold text-white">&lt; 3.5s</span>
                Generation Speed
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Right Column: Authentic Login Panel */}
      <div className="relative flex w-full flex-col justify-center px-6 py-12 lg:w-[45%] lg:px-12 xl:w-[40%]">
        {/* Escape Hatch (Cancel/Back to Home) */}
        <Link
          href="/"
          className="absolute top-6 right-6 flex items-center gap-2 rounded-lg border border-edge bg-ink/20 px-3 py-1.5 text-xs font-semibold text-gray-400 transition-all hover:bg-panel hover:text-white"
        >
          <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
          </svg>
          Cancel
        </Link>

        <div className="mx-auto w-full max-w-sm">
          {/* Brand & Greetings */}
          <div className="flex flex-col items-center text-center lg:items-start lg:text-left">
            <BrandLogo size="lg" className="mb-8" />
            <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Sign in to {BRAND.name}
            </h1>
            <p className="mt-3 text-sm text-gray-400">
              Connect via Google authorization to claim welfare credits, pull cases, and manage your inventory.
            </p>
          </div>

          {/* Action Area */}
          <div className="mt-10">
            <button
              onClick={handleSignIn}
              disabled={busy}
              className="group relative flex w-full items-center justify-center gap-3 rounded-xl border border-white/10 bg-white/5 px-4 py-3.5 text-sm font-semibold text-white shadow-md transition-all hover:border-neon/40 hover:bg-white/10 hover:shadow-[0_0_20px_-3px_rgba(0,242,254,0.2)] disabled:opacity-50"
            >
              {busy ? (
                <span className="h-5 w-5 animate-spin rounded-full border-2 border-white border-t-transparent" />
              ) : (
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
              )}
              <span>{busy ? "Signing in..." : "Continue with Google"}</span>
            </button>

            {error && (
              <div className="mt-4 rounded-xl border border-ur/20 bg-ur/5 p-3.5 text-center text-sm font-medium text-ur">
                {error}
              </div>
            )}
          </div>

          {/* Legal / TOS section */}
          <div className="mt-12 text-center lg:text-left">
            <p className="text-[11px] text-gray-500">
              By signing in, you agree to our terms and conditions.
            </p>
            <div className="mt-3 flex justify-center gap-4 text-xs text-gray-500 lg:justify-start">
              <Link href="/legal/terms" className="hover:text-white transition">Terms of Service</Link>
              <span>&middot;</span>
              <Link href="/legal/privacy" className="hover:text-white transition">Privacy Policy</Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

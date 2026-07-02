"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import Link from "@/components/Link";
import { BrandLogo } from "@/components/BrandLogo";
import { BRAND } from "@/lib/branding";
import { signInWithCredentials } from "@/lib/auth/client";

/**
 * Login page — email + password with Auth.js Credentials provider.
 * Auth.js provides CSRF protection automatically.
 */
export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await signInWithCredentials(email, password);
      router.push("/forge");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign-in failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-row bg-ink text-[#e7e7ef]">
      {/* Left Column: Brand Visual */}
      <div className="relative hidden w-0 flex-1 overflow-hidden bg-radial-gradient lg:flex lg:flex-col lg:items-center lg:justify-center p-12 border-r border-edge bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-indigo-950/20 via-ink to-ink">
        <div className="absolute top-1/4 left-1/4 h-96 w-96 rounded-full bg-neon/10 blur-3xl" />
        <div className="absolute bottom-1/4 right-1/4 h-96 w-96 rounded-full bg-ssr/5 blur-3xl" />

        <div className="relative z-10 w-full max-w-lg flex flex-col items-center">
          <div className="relative w-full max-w-sm rounded-2xl border border-white/10 bg-white/[0.02] p-8 shadow-2xl backdrop-blur-md">
            <div className="absolute top-4 left-4 z-20 flex items-center gap-2 rounded-full border border-white/10 bg-ink/80 px-3 py-1 text-[11px] font-semibold tracking-wider text-neon uppercase backdrop-blur-sm">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-neon" />
              v2.4
            </div>
            <div className="mt-12 space-y-4">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-3 w-full rounded-full bg-white/5 animate-pulse" style={{ animationDelay: `${i * 0.15}s` }} />
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Right Column: Login */}
      <div className="relative flex w-full flex-col justify-center px-6 py-12 lg:w-[45%] lg:px-12 xl:w-[40%]">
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
          <div className="flex flex-col items-center text-center lg:items-start lg:text-left">
            <BrandLogo size="lg" className="mb-8" />
            <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Sign in to {BRAND.name}
            </h1>
            <p className="mt-3 text-sm text-gray-400">
              Use your email and password. Auth.js secures this session with CSRF protection.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="mt-10 space-y-4">
            <div>
              <label htmlFor="email" className="block text-xs font-medium text-gray-400 mb-1.5">
                Email
              </label>
              <input
                id="email"
                type="email"
                required
                autoComplete="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-white placeholder-gray-500 outline-none transition focus:border-neon/40 focus:bg-white/10"
              />
            </div>
            <div>
              <label htmlFor="password" className="block text-xs font-medium text-gray-400 mb-1.5">
                Password
              </label>
              <input
                id="password"
                type="password"
                required
                autoComplete="current-password"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-white placeholder-gray-500 outline-none transition focus:border-neon/40 focus:bg-white/10"
              />
            </div>

            <button
              type="submit"
              disabled={busy}
              className="group relative flex w-full items-center justify-center rounded-xl bg-neon px-4 py-3.5 text-sm font-semibold text-white shadow-glow transition hover:bg-neonSoft disabled:opacity-50"
            >
              {busy ? (
                <span className="h-5 w-5 animate-spin rounded-full border-2 border-white border-t-transparent" />
              ) : (
                "Sign in"
              )}
            </button>

            {error && (
              <div className="rounded-xl border border-ur/20 bg-ur/5 p-3.5 text-center text-sm font-medium text-ur">
                {error}
              </div>
            )}
          </form>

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
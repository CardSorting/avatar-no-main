"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "@/components/Link";
import { BrandLogo } from "@/components/BrandLogo";
import { BRAND } from "@/lib/branding";
import { signInWithCredentials } from "@/lib/auth/client";

type Mode = "signin" | "signup";

async function parseError(response: Response): Promise<string> {
  const body = await response.json().catch(() => null) as { error?: string } | null;
  return body?.error ?? "Something went wrong. Please try again.";
}

export function AuthPanel({ callbackUrl, initialMode }: { callbackUrl: string; initialMode: Mode }) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>(initialMode);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function switchMode(next: Mode) {
    setMode(next);
    setError(null);
    setPassword("");
    setConfirmPassword("");
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    if (mode === "signup" && password !== confirmPassword) {
      setError("Passwords do not match");
      return;
    }

    setBusy(true);
    try {
      if (mode === "signup") {
        const response = await fetch("/api/auth/register", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ name, email, password }),
        });
        if (!response.ok) throw new Error(await parseError(response));
      }
      await signInWithCredentials(email, password);
      // The refreshed login page sees the new cookie and performs the safe
      // callback redirect while updating the persistent account header.
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Authentication failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="relative isolate overflow-hidden px-4 py-12 sm:px-6 sm:py-20">
      <div className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(circle_at_20%_20%,rgba(124,58,237,0.16),transparent_34%),radial-gradient(circle_at_80%_70%,rgba(34,211,238,0.08),transparent_30%)]" />
      <div className="mx-auto grid max-w-5xl overflow-hidden rounded-3xl border border-white/10 bg-panel/70 shadow-2xl shadow-black/30 backdrop-blur-xl lg:grid-cols-[1.05fr_0.95fr]">
        <div className="relative hidden min-h-[640px] overflow-hidden border-r border-white/10 p-10 lg:flex lg:flex-col lg:justify-between">
          <div className="absolute inset-0 bg-[linear-gradient(145deg,rgba(124,58,237,0.16),transparent_48%)]" />
          <div className="relative"><BrandLogo size="lg" /></div>
          <div className="relative">
            <p className="text-xs font-semibold uppercase tracking-[0.24em] text-neon">Your collection, secured</p>
            <h1 className="mt-4 max-w-md text-4xl font-bold leading-tight text-white">
              Create, collect, and trade from one account.
            </h1>
            <p className="mt-5 max-w-md text-sm leading-6 text-gray-400">
              Your profile keeps your avatars, credits, studio creations, and marketplace activity together across devices.
            </p>
          </div>
          <div className="relative grid grid-cols-3 gap-3 text-center text-xs text-gray-400">
            {['Private sessions', 'Secure passwords', 'Stable ownership'].map((item) => (
              <div key={item} className="rounded-xl border border-white/10 bg-black/10 px-2 py-3">{item}</div>
            ))}
          </div>
        </div>

        <div className="flex min-h-[640px] items-center p-6 sm:p-10 lg:p-12">
          <div className="w-full">
            <BrandLogo size="md" className="mb-8 lg:hidden" />
            <div className="grid grid-cols-2 rounded-xl bg-black/20 p-1" role="tablist" aria-label="Account access">
              {(["signin", "signup"] as const).map((item) => (
                <button
                  key={item}
                  type="button"
                  role="tab"
                  aria-selected={mode === item}
                  onClick={() => switchMode(item)}
                  className={`rounded-lg px-4 py-2.5 text-sm font-semibold transition ${mode === item ? "bg-white/10 text-white shadow-sm" : "text-gray-400 hover:text-white"}`}
                >
                  {item === "signin" ? "Sign in" : "Create account"}
                </button>
              ))}
            </div>

            <div className="mt-8">
              <h2 className="text-2xl font-bold text-white">
                {mode === "signin" ? "Welcome back" : `Join ${BRAND.name}`}
              </h2>
              <p className="mt-2 text-sm text-gray-400">
                {mode === "signin" ? "Enter your account details to continue." : "Start with a free account. No payment details needed."}
              </p>
            </div>

            <form onSubmit={submit} className="mt-8 space-y-5">
              {mode === "signup" && (
                <Field label="Display name" id="name">
                  <input id="name" name="name" type="text" autoComplete="name" maxLength={80} value={name} onChange={(event) => setName(event.target.value)} className="auth-input" placeholder="How should we call you?" />
                </Field>
              )}
              <Field label="Email" id="email">
                <input id="email" name="email" type="email" inputMode="email" autoComplete="email" required maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} className="auth-input" placeholder="you@example.com" />
              </Field>
              <Field label="Password" id="password" hint={mode === "signup" ? "At least 8 characters" : undefined}>
                <input id="password" name="password" type="password" autoComplete={mode === "signin" ? "current-password" : "new-password"} required minLength={8} maxLength={128} value={password} onChange={(event) => setPassword(event.target.value)} className="auth-input" placeholder="••••••••" />
              </Field>
              {mode === "signup" && (
                <Field label="Confirm password" id="confirm-password">
                  <input id="confirm-password" name="confirmPassword" type="password" autoComplete="new-password" required minLength={8} maxLength={128} value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} className="auth-input" placeholder="••••••••" />
                </Field>
              )}

              {error && <div role="alert" className="rounded-xl border border-ur/30 bg-ur/10 px-4 py-3 text-sm text-ur">{error}</div>}

              <button type="submit" disabled={busy} className="flex w-full items-center justify-center rounded-xl bg-neon px-4 py-3.5 text-sm font-semibold text-white shadow-glow transition hover:bg-neonSoft disabled:cursor-wait disabled:opacity-60">
                {busy ? <span className="h-5 w-5 animate-spin rounded-full border-2 border-white/40 border-t-white" aria-label="Working" /> : mode === "signin" ? "Sign in" : "Create my account"}
              </button>
            </form>

            <p className="mt-7 text-center text-xs leading-5 text-gray-500">
              By continuing, you agree to our <Link href="/legal/terms" className="text-gray-300 hover:text-white">Terms</Link> and <Link href="/legal/privacy" className="text-gray-300 hover:text-white">Privacy Policy</Link>.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

function Field({ label, id, hint, children }: { label: string; id: string; hint?: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between">
        <label htmlFor={id} className="text-xs font-medium text-gray-300">{label}</label>
        {hint && <span className="text-[11px] text-gray-500">{hint}</span>}
      </div>
      {children}
    </div>
  );
}

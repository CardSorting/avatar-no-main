"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "@/components/Link";
import { useWallet } from "@/components/WalletProvider";
import type { UserCredits } from "@/lib/credits";

type ClaimPhase = "idle" | "claiming" | "success" | "error";
type ClaimResponse = {
  ok?: boolean;
  error?: string;
  creditsAdded?: number;
  duplicate?: boolean;
  wallet?: UserCredits;
};

function formatCountdown(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  return [h, m, s].map((part) => part.toString().padStart(2, "0")).join(":");
}

function formatInterval(seconds: number): string {
  if (seconds % 3600 === 0) {
    const hours = seconds / 3600;
    return `${hours} ${hours === 1 ? "hour" : "hours"}`;
  }
  if (seconds % 60 === 0) {
    const minutes = seconds / 60;
    return `${minutes} ${minutes === 1 ? "minute" : "minutes"}`;
  }
  return `${seconds} seconds`;
}

function newIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `claim_${Date.now()}_${Math.random().toString(36).slice(2)}`;
}

export function DripStation({
  initialCredits,
  returnTo = null,
  walletKey,
}: {
  initialCredits: UserCredits;
  returnTo?: string | null;
  walletKey: string;
}) {
  const { scope, snapshot, status: walletStatus, scopeWallet, seedSnapshot, commitSnapshot, refresh } = useWallet();
  const wallet = scope === walletKey && snapshot ? snapshot : initialCredits;
  const [phase, setPhase] = useState<ClaimPhase>("idle");
  const [message, setMessage] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [clockOffset, setClockOffset] = useState(() => initialCredits.serverTime - Date.now());
  const [particles, setParticles] = useState<Array<{ id: number; x: number; delay: number; amount: number }>>([]);
  const pendingKeyRef = useRef<string | null>(null);
  const particleTimerRef = useRef<number | null>(null);

  useEffect(() => {
    scopeWallet(walletKey);
    seedSnapshot(initialCredits);
  }, [initialCredits, scopeWallet, seedSnapshot, walletKey]);
  useEffect(() => setClockOffset(wallet.serverTime - Date.now()), [wallet.serverTime]);

  useEffect(() => {
    const update = () => setNow(Date.now());
    const interval = window.setInterval(update, 1000);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => () => {
    if (particleTimerRef.current != null) window.clearTimeout(particleTimerRef.current);
  }, []);

  const serverNow = now + clockOffset;
  const timeLeft = wallet.nextDripTime > 0
    ? Math.max(0, Math.ceil((wallet.nextDripTime - serverNow) / 1000))
    : 0;
  const isFull = wallet.creditsRemaining >= wallet.dripCap;
  const isAvailable = !isFull && (wallet.nextDripTime === 0 || timeLeft === 0);
  const claimable = Math.max(0, Math.min(wallet.dripAmount, wallet.dripCap - wallet.creditsRemaining));
  const fillPercentage = Math.min(100, Math.max(0, (wallet.creditsRemaining / wallet.dripCap) * 100));
  const isClaiming = phase === "claiming";

  const statusCopy = useMemo(() => {
    if (isClaiming) return { title: "Securing refill", body: "Confirming your wallet and refill window…" };
    if (isFull) return {
      title: "Tank full",
      body: "Spend credits in Forge, Studio, or Marketplace to make room for another refill.",
    };
    if (isAvailable) return {
      title: "Refill ready",
      body: `Your tank has room for ${claimable.toLocaleString()} more ${claimable === 1 ? "credit" : "credits"}.`,
    };
    return { title: "Tank refilling", body: "Your next free refill unlocks automatically when the timer reaches zero." };
  }, [claimable, isAvailable, isClaiming, isFull]);

  async function claim() {
    if (isClaiming || !isAvailable || claimable <= 0) return;
    const idempotencyKey = pendingKeyRef.current ?? newIdempotencyKey();
    const lastDripBeforeClaim = wallet.lastDripTime;
    pendingKeyRef.current = idempotencyKey;
    setPhase("claiming");
    setMessage(null);

    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 12_000);
    try {
      const response = await fetch("/api/credits/drip", {
        method: "POST",
        headers: { "Idempotency-Key": idempotencyKey, accept: "application/json" },
        signal: controller.signal,
      });
      const data = await response.json().catch(() => null) as ClaimResponse | null;
      if (data?.wallet) commitSnapshot(data.wallet);

      if (!response.ok || !data?.wallet) {
        if (data?.wallet && data.wallet.lastDripTime > lastDripBeforeClaim) {
          pendingKeyRef.current = null;
          setPhase("success");
          setMessage("Refill confirmed. Your wallet was updated while the request was reconnecting.");
          return;
        }
        const retryable = response.status === 503 || response.status >= 500;
        if (!retryable) pendingKeyRef.current = null;
        setPhase("error");
        setMessage(
          data?.error === "tank_full"
            ? "Your tank is already full. Your balance has been refreshed."
            : data?.error === "drip_on_cooldown"
              ? "That refill is still charging. The timer has been refreshed."
              : retryable
                ? "The wallet is temporarily busy. Retry safely—this claim will not be duplicated."
                : "We could not confirm the refill. Your wallet has been refreshed.",
        );
        return;
      }

      pendingKeyRef.current = null;
      setPhase("success");
      const added = data.creditsAdded ?? 0;
      setMessage(data.duplicate
        ? `Refill confirmed. Your ${added.toLocaleString()} credits were already secured.`
        : `Refill secured: +${added.toLocaleString()} ${added === 1 ? "credit" : "credits"}.`);

      setParticles(Array.from({ length: 8 }, (_, index) => ({
        id: Date.now() + index,
        x: Math.random() * 80 - 40,
        delay: index * 80,
        amount: added,
      })));
      if (particleTimerRef.current != null) window.clearTimeout(particleTimerRef.current);
      particleTimerRef.current = window.setTimeout(() => setParticles([]), 2000);
    } catch {
      const reconciled = await refresh();
      if (reconciled && reconciled.lastDripTime > lastDripBeforeClaim) {
        pendingKeyRef.current = null;
        setPhase("success");
        setMessage("Refill confirmed after reconnecting. Your balance is up to date.");
      } else {
        setPhase("error");
        setMessage("Connection interrupted. Retry safely—this claim will not be duplicated.");
      }
    } finally {
      window.clearTimeout(timeout);
      setPhase((current) => current === "claiming" ? "idle" : current);
    }
  }

  return (
    <div className="mt-8 flex flex-col items-center">
      <style jsx global>{`
        @keyframes float { 0%, 100% { transform: translateY(0) scale(1); } 50% { transform: translateY(-6px) scale(1.03); } }
        @keyframes drip-fall { 0% { transform: translateY(-20px) scale(0.7); opacity: 0; } 30% { opacity: 0.8; } 100% { transform: translateY(40px) scale(0.4); opacity: 0; } }
        @keyframes wave-spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
        @keyframes particle-fade-up { 0% { transform: translateY(0) scale(0.8); opacity: 0; } 20% { opacity: 1; } 100% { transform: translateY(-65px) scale(1.3); opacity: 0; } }
        .animate-float { animation: float 4s ease-in-out infinite; }
        .animate-drip-flow { animation: drip-fall 2s cubic-bezier(0.5, 0, 0.75, 0) infinite; }
        .animate-particle { animation: particle-fade-up 1.5s cubic-bezier(0.25, 1, 0.5, 1) forwards; }
        .liquid-tank { position: relative; width: 110px; height: 110px; border-radius: 50%; border: 2.5px solid #23232f; background: #07070b; overflow: hidden; box-shadow: 0 0 35px -8px rgba(124, 92, 255, 0.45), inset 0 0 15px rgba(0, 0, 0, 0.6); }
        .liquid-wave { position: absolute; inset: auto 0 0; width: 100%; background: linear-gradient(to top, #7c5cff, #a78bff); transition: height 0.6s cubic-bezier(0.4, 0, 0.2, 1); }
        .wave-rotating, .wave-rotating-overlay { position: absolute; width: 250px; height: 250px; bottom: 97%; left: -70px; background: #101019; border-radius: 41%; animation: wave-spin 9s linear infinite; }
        .wave-rotating-overlay { background: rgba(167, 139, 255, 0.25); border-radius: 38%; animation-duration: 5.5s; }
      `}</style>

      <section className="relative w-full max-w-md overflow-hidden rounded-2xl border border-edge bg-panel p-6 text-center shadow-glow sm:p-8" aria-labelledby="drip-status-title">
        <div className="pointer-events-none absolute -left-24 -top-24 h-48 w-48 rounded-full bg-neon/10 blur-[100px]" aria-hidden />
        <div className="pointer-events-none absolute -bottom-24 -right-24 h-48 w-48 rounded-full bg-neonSoft/10 blur-[100px]" aria-hidden />

        <div className="relative mx-auto mb-6 flex items-center justify-center" aria-hidden>
          {!isFull && !isAvailable && <div className="animate-drip-flow absolute -top-6 left-1/2 z-20 -translate-x-1/2 text-neonSoft opacity-50">●</div>}
          <div className="liquid-tank flex items-center justify-center">
            <div className="liquid-wave" style={{ height: `${fillPercentage}%` }}>
              <div className="wave-rotating-overlay" />
              <div className="wave-rotating" />
            </div>
            <svg className="animate-float absolute z-10 h-9 w-9 text-white drop-shadow-[0_0_6px_rgba(167,139,255,0.75)]" viewBox="0 0 24 24" fill="currentColor">
              <path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z" />
            </svg>
            {particles.map((particle) => (
              <span key={particle.id} className="animate-particle pointer-events-none absolute z-30 select-none text-xs font-bold text-gold" style={{ left: `calc(50% + ${particle.x}px - 10px)`, top: "50%", animationDelay: `${particle.delay}ms` }}>
                +{particle.amount}
              </span>
            ))}
          </div>
        </div>

        <p className="text-xs font-semibold uppercase tracking-[0.25em] text-gray-500">Wallet balance</p>
        <p className="mt-1 text-3xl font-bold tabular-nums text-white">
          {wallet.creditsRemaining.toLocaleString()}
          <span className="ml-2 text-xs font-normal text-gray-500">credits</span>
        </p>
        <div className="mx-auto mt-3 h-1.5 max-w-xs overflow-hidden rounded-full bg-ink" aria-hidden>
          <div className="h-full rounded-full bg-gradient-to-r from-neon to-neonSoft transition-[width] duration-500 motion-reduce:transition-none" style={{ width: `${fillPercentage}%` }} />
        </div>
        <p className="mx-auto mt-3 max-w-xs text-[11px] leading-relaxed text-gray-400">
          Up to <span className="font-semibold text-neonSoft">+{wallet.dripAmount}</span> every {formatInterval(wallet.dripIntervalSeconds)} while below the {wallet.dripCap}-credit refill cap.
        </p>

        <div className="mt-6 rounded-xl border border-edge/60 bg-ink/50 p-4">
          <h2 id="drip-status-title" className={`text-sm font-semibold ${isAvailable && !isClaiming ? "text-neonSoft" : isFull ? "text-gold" : "text-white"}`}>{statusCopy.title}</h2>
          <p className="mt-1 text-xs text-gray-400">{statusCopy.body}</p>
          {!isFull && !isAvailable && !isClaiming && (
            <time dateTime={new Date(wallet.nextDripTime).toISOString()} className="mt-3 block font-mono text-xl font-bold tabular-nums tracking-wider text-white">
              {formatCountdown(timeLeft)}
            </time>
          )}
        </div>

        <button
          type="button"
          onClick={claim}
          disabled={isClaiming || !isAvailable || claimable <= 0}
          aria-busy={isClaiming}
          className="mt-5 min-h-12 w-full rounded-xl bg-neon px-6 py-3.5 text-sm font-semibold text-white shadow-glow transition hover:bg-neonSoft active:scale-[0.99] disabled:cursor-not-allowed disabled:border disabled:border-edge disabled:bg-panelMuted disabled:text-gray-500 disabled:shadow-none motion-reduce:transform-none"
        >
          {isClaiming ? "Securing refill…" : isFull ? "Tank full" : !isAvailable ? "Refill charging" : `Claim +${claimable.toLocaleString()}`}
        </button>

        <div className="min-h-6" aria-live="polite" aria-atomic="true">
          {message && <p className={`mt-3 text-xs font-medium ${phase === "error" ? "text-ur" : "text-emerald-400"}`}>{message}</p>}
          {!message && walletStatus === "error" && <p className="mt-3 text-xs text-amber-400">Balance sync paused. We’ll retry automatically.</p>}
        </div>

        {phase === "success" && returnTo && (
          <Link href={returnTo} className="mt-3 inline-flex min-h-11 items-center justify-center rounded-lg border border-neon/40 px-4 py-2 text-sm font-medium text-neonSoft transition hover:bg-neon/10">
            Continue where you left off →
          </Link>
        )}

        {isFull && (
          <div className="mt-4 flex justify-center gap-4 text-xs">
            <Link href="/forge" className="text-neonSoft hover:text-white">Open Forge</Link>
            <Link href="/marketplace" className="text-neonSoft hover:text-white">Browse Marketplace</Link>
          </div>
        )}

        {wallet.recentActivity.length > 0 && (
          <div className="mt-6 border-t border-edge/60 pt-5 text-left">
            <h3 className="mb-2.5 text-[10px] font-semibold uppercase tracking-wider text-gray-500">Recent wallet activity</h3>
            <div className="space-y-2">
              {wallet.recentActivity.map((entry) => (
                <div key={entry.id} className="flex items-center justify-between rounded-lg border border-edge/40 bg-ink/30 p-2 text-[11px]">
                  <div className="flex items-center gap-1.5">
                    <span className={`font-bold ${entry.amount > 0 ? "text-emerald-400" : "text-gray-300"}`}>
                      {entry.amount > 0 ? "+" : ""}{entry.amount.toLocaleString()}
                    </span>
                    <span className="text-gray-400">{entry.label}</span>
                  </div>
                  <time dateTime={entry.timestamp} className="font-mono text-[10px] text-gray-600">
                    {new Date(entry.timestamp).toLocaleDateString("en-US", { month: "short", day: "numeric" })}, {new Date(entry.timestamp).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" })}
                  </time>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

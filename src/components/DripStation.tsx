"use client";

import { useEffect, useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import Link from "@/components/Link";
import { broadcastCreditBalance } from "@/lib/client/wallet-events";

interface DripInfo {
  creditsRemaining: number;
  creditsLimit: number;
  lastDripTime: number;
  nextDripTime: number;
  dripAmount: number;
  dripCap: number;
  dripIntervalSeconds: number;
  isDripAvailable: boolean;
  lastPurchaseTime: number;
  nextPurchaseTime: number;
  isPurchaseAvailable: boolean;
  history: Array<{ id: string; type: string; amount: number; timestamp: string }>;
}

export function DripStation({ initialCredits }: { initialCredits: DripInfo }) {
  const [credits, setCredits] = useState(initialCredits.creditsRemaining);
  const [nextDrip, setNextDrip] = useState(initialCredits.nextDripTime);
  const [isAvailable, setIsAvailable] = useState(initialCredits.isDripAvailable);
  const [timeLeft, setTimeLeft] = useState(0);
  const [purchaseTimeLeft, setPurchaseTimeLeft] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [particles, setParticles] = useState<Array<{ id: number; x: number; y: number; delay: number }>>([]);

  let storeLockedParam = null;
  try {
    const searchParams = useSearchParams();
    storeLockedParam = searchParams.get("store_locked");
  } catch {
    /* ignore fallback */
  }

  const dripCap = initialCredits.dripCap;
  const dripAmount = initialCredits.dripAmount;

  // Calculate percentage of drip capacity (capped at 100%)
  const fillPercentage = Math.min(100, Math.max(0, (credits / dripCap) * 100));

  // Timer effect
  useEffect(() => {
    function updateTimer() {
      const now = Date.now();

      // Drip Cooldown
      if (nextDrip > 0) {
        const diff = Math.max(0, Math.ceil((nextDrip - now) / 1000));
        setTimeLeft(diff);

        // If timer hit zero and we have space in the tank, we can claim
        if (diff === 0 && credits < dripCap) {
          setIsAvailable(true);
        }
      } else {
        setTimeLeft(0);
      }

      // Purchase Cooldown
      if (initialCredits.nextPurchaseTime > 0) {
        const pDiff = Math.max(0, Math.ceil((initialCredits.nextPurchaseTime - now) / 1000));
        setPurchaseTimeLeft(pDiff);
      } else {
        setPurchaseTimeLeft(0);
      }
    }

    updateTimer();
    const interval = setInterval(updateTimer, 1000);
    return () => clearInterval(interval);
  }, [nextDrip, credits, dripCap, initialCredits.nextPurchaseTime]);

  async function claim() {
    if (busy || !isAvailable || credits >= dripCap) return;
    setBusy(true);
    setError(null);
    setSuccessMsg(null);

    try {
      const res = await fetch("/api/credits/drip", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });
      const data = await res.json();
      
      if (!res.ok) {
        setError(
          data.error === "tank_full"
            ? "Your Drip Tank is already at or above maximum capacity."
            : data.error === "drip_on_cooldown"
            ? "Refill is still on cooldown."
            : "Refill failed. Please try again."
        );
        return;
      }

      setCredits(data.creditsRemaining);
      broadcastCreditBalance(data.creditsRemaining);
      // set new cooldown
      const newNextDrip = Date.now() + initialCredits.dripIntervalSeconds * 1000;
      setNextDrip(newNextDrip);
      setIsAvailable(false);
      setSuccessMsg(`Successfully claimed +${data.creditsAdded} credits!`);

      // Trigger particle explosion out of the tank
      const newParticles = Array.from({ length: 8 }, (_, i) => ({
        id: Date.now() + i,
        x: Math.random() * 80 - 40,
        y: Math.random() * 40 - 20,
        delay: i * 80,
      }));
      setParticles(newParticles);
      setTimeout(() => setParticles([]), 2000);

    } catch {
      setError("Network error. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  // Format time remaining: HH:MM:SS
  const formatTime = (seconds: number) => {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = seconds % 60;
    return [
      h.toString().padStart(2, "0"),
      m.toString().padStart(2, "0"),
      s.toString().padStart(2, "0"),
    ].join(":");
  };

  return (
    <div className="mt-8 flex flex-col items-center">
      {/* CSS animation styles */}
      <style jsx global>{`
        @keyframes float {
          0%, 100% { transform: translateY(0) scale(1); }
          50% { transform: translateY(-6px) scale(1.03); }
        }
        @keyframes drip-fall {
          0% { transform: translateY(-20px) scale(0.7); opacity: 0; }
          30% { opacity: 0.8; }
          100% { transform: translateY(40px) scale(0.4); opacity: 0; }
        }
        @keyframes wave-spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        .animate-float {
          animation: float 4s ease-in-out infinite;
        }
        .animate-drip-flow {
          animation: drip-fall 2s cubic-bezier(0.5, 0, 0.75, 0) infinite;
        }
        @keyframes particle-fade-up {
          0% { transform: translateY(0) scale(0.8); opacity: 0; }
          20% { opacity: 1; }
          100% { transform: translateY(-65px) scale(1.3); opacity: 0; }
        }
        .animate-particle {
          animation: particle-fade-up 1.5s cubic-bezier(0.25, 1, 0.5, 1) forwards;
        }
        .liquid-tank {
          position: relative;
          width: 110px;
          height: 110px;
          border-radius: 50%;
          border: 2.5px solid #23232f;
          background: #07070b;
          overflow: hidden;
          box-shadow: 0 0 35px -8px rgba(124, 92, 255, 0.45), inset 0 0 15px rgba(0, 0, 0, 0.6);
        }
        .liquid-wave {
          position: absolute;
          bottom: 0;
          left: 0;
          width: 100%;
          background: linear-gradient(to top, #7c5cff, #a78bff);
          transition: height 0.6s cubic-bezier(0.4, 0, 0.2, 1);
        }
        .wave-rotating {
          position: absolute;
          width: 240px;
          height: 240px;
          bottom: 96%;
          left: -65px;
          background: #101019;
          border-radius: 41%;
          animation: wave-spin 9s linear infinite;
        }
        .wave-rotating-overlay {
          position: absolute;
          width: 250px;
          height: 250px;
          bottom: 98%;
          left: -70px;
          background: rgba(167, 139, 255, 0.25);
          border-radius: 38%;
          animation: wave-spin 5.5s linear infinite;
        }
      `}</style>

      {/* Drip Refill Station Container */}
      <div className="w-full max-w-md rounded-2xl border border-edge bg-panel p-8 shadow-glow text-center relative overflow-hidden">
        {/* Glow behind container */}
        <div className="absolute -top-24 -left-24 h-48 w-48 rounded-full bg-neon/10 blur-[100px] pointer-events-none" />
        <div className="absolute -bottom-24 -right-24 h-48 w-48 rounded-full bg-neonSoft/10 blur-[100px] pointer-events-none" />

        {/* Circular Liquid Wave Tank Visualizer */}
        <div className="relative mx-auto flex items-center justify-center mb-6">
          {/* Dripping background elements falling into the beaker */}
          {credits < dripCap && !isAvailable && (
            <div className="absolute -top-6 left-1/2 -translate-x-1/2 text-neonSoft opacity-50 animate-drip-flow z-20">
              <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="currentColor">
                <path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z" />
              </svg>
            </div>
          )}
          
          <div className="liquid-tank flex items-center justify-center">
            {/* The rising/falling wave liquid */}
            <div className="liquid-wave" style={{ height: `${fillPercentage}%` }}>
              <div className="wave-rotating-overlay" />
              <div className="wave-rotating" />
            </div>

            {/* Glowing Droplet in Beaker Center */}
            <div className="absolute inset-0 flex items-center justify-center z-10 select-none animate-float">
              <svg className="w-9 h-9 text-white filter drop-shadow-[0_0_6px_rgba(167,139,255,0.75)]" viewBox="0 0 24 24" fill="currentColor">
                <path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z" />
              </svg>
            </div>

            {/* Floating Claim Particles */}
            {particles.map((p) => (
              <span
                key={p.id}
                className="absolute text-gold font-bold text-xs select-none animate-particle pointer-events-none z-30 filter drop-shadow-[0_0_3px_#ffd166]"
                style={{
                  left: `calc(50% + ${p.x}px - 10px)`,
                  top: `calc(50% + ${p.y}px - 10px)`,
                  animationDelay: `${p.delay}ms`,
                }}
              >
                +{dripAmount}
              </span>
            ))}
          </div>
        </div>

        <h3 className="text-xs font-semibold uppercase tracking-[0.25em] text-gray-500 mb-1">
          Refill Station Status
        </h3>
        <p className="text-2xl font-bold text-white mb-4">
          {credits.toLocaleString()}{" "}
          <span className="text-xs text-gray-500 font-normal">/ {dripCap} Max Free Capacity</span>
        </p>

        {/* Tank Info Rules */}
        <p className="text-[11px] text-gray-400 mb-6 max-w-xs mx-auto leading-relaxed">
          Refill Rate: <span className="text-neonSoft font-semibold">+{dripAmount} credits</span> every{" "}
          <span className="text-white font-semibold">{initialCredits.dripIntervalSeconds / 3600} hours</span>. 
          Free claims automatically pause when balance reaches the <span className="text-gold font-semibold">{dripCap} credit limit</span>.
        </p>

        {/* Status display */}
        <div className="mb-6 p-4 rounded-xl bg-ink/50 border border-edge/60">
          {credits >= dripCap ? (
            <div>
              <p className="text-sm font-semibold text-gold">Tank Capped</p>
              <p className="text-xs text-gray-500 mt-1">
                Your wallet is above the free claim threshold. Spend credits on pulls or auctions to resume dripping.
              </p>
            </div>
          ) : isAvailable ? (
            <div>
              <p className="text-sm font-semibold text-neonSoft animate-pulse">Refill Ready</p>
              <p className="text-xs text-gray-400 mt-1">
                Tank accumulated credits. Claim your free top-off now!
              </p>
            </div>
          ) : (
            <div>
              <p className="text-xs text-gray-500 uppercase tracking-widest">Next claim available in</p>
              <p className="text-xl font-mono font-bold text-white mt-1.5 tracking-wider">
                {formatTime(timeLeft)}
              </p>
            </div>
          )}
        </div>

        {/* Claim Button */}
        <button
          onClick={claim}
          disabled={busy || !isAvailable || credits >= dripCap}
          className={`w-full py-3.5 px-6 rounded-xl text-sm font-semibold transition-all duration-300 ${
            isAvailable && credits < dripCap
              ? "bg-neon text-white hover:bg-neonSoft shadow-glow hover:scale-[1.01] active:scale-[0.99] cursor-pointer"
              : "bg-panelMuted border border-edge text-gray-600 cursor-not-allowed"
          }`}
        >
          {busy ? "Securing Claim..." : isAvailable ? "Claim Refill" : "Tank Refilling"}
        </button>

        {error && <p className="mt-4 text-xs font-medium text-ur">{error}</p>}
        {successMsg && <p className="mt-4 text-xs font-medium text-neonSoft">{successMsg}</p>}

        {/* Refill History Logs */}
        {initialCredits.history && initialCredits.history.length > 0 && (
          <div className="mt-6 pt-5 border-t border-edge/60 text-left">
            <h4 className="text-[10px] font-semibold uppercase tracking-wider text-gray-500 mb-2.5">
              Refill History Logs
            </h4>
            <div className="space-y-2">
              {initialCredits.history.map((h) => {
                const date = new Date(h.timestamp);
                const timeStr = date.toLocaleTimeString("en-US", {
                  hour: "2-digit",
                  minute: "2-digit",
                  hour12: false,
                });
                const dateStr = date.toLocaleDateString("en-US", {
                  month: "short",
                  day: "numeric",
                });
                
                return (
                  <div key={h.id} className="flex items-center justify-between text-[11px] bg-ink/30 border border-edge/40 rounded-lg p-2">
                    <div className="flex items-center gap-1.5">
                      <span className="text-gold font-bold">+{h.amount.toLocaleString()}</span>
                      <span className="text-gray-400">
                        {h.type === "drip" ? "Claim Refill" : "Premium Store Pack"}
                      </span>
                    </div>
                    <span className="text-gray-600 font-mono text-[10px]">
                      {dateStr}, {timeStr}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Search param store locked warning */}
      {storeLockedParam && (
        <div className="mt-6 mb-2 w-full max-w-md rounded-xl border border-ur/30 bg-ur/5 p-4 text-xs text-ur text-center shadow-[0_0_15px_rgba(255,92,168,0.15)] animate-pulse">
          <strong>Access Denied:</strong> Emergency Store is currently locked. Refill packs are only accessible as a last resort when you are completely out of credits (&lt; 10) and the drip refill is on cooldown.
        </div>
      )}

      {/* Emergency Store Access (invoking scarcity) */}
      {(() => {
        const isStoreUnlocked = credits < 10 && !isAvailable;
        return (
          <div className="mt-8 w-full max-w-md rounded-xl border border-edge/60 bg-panelMuted/50 p-5 text-center relative overflow-hidden">
            <div className="flex items-center justify-between gap-4">
              <div className="text-left">
                <h4 className="text-xs font-semibold text-white flex items-center gap-1.5">
                  <span>Emergency Store Access</span>
                  {!isStoreUnlocked ? (
                    <span className="px-1.5 py-0.5 rounded bg-ur/10 text-ur text-[9px] font-bold uppercase tracking-wider">
                      Locked
                    </span>
                  ) : purchaseTimeLeft > 0 ? (
                    <span className="px-1.5 py-0.5 rounded bg-gold/10 text-gold text-[9px] font-bold uppercase tracking-wider">
                      Cooldown
                    </span>
                  ) : (
                    <span className="px-1.5 py-0.5 rounded bg-green-500/10 text-green-400 text-[9px] font-bold uppercase tracking-wider">
                      Unlocked
                    </span>
                  )}
                </h4>
                <p className="mt-1 text-[11px] text-gray-500 max-w-[260px] leading-relaxed">
                  {!isStoreUnlocked
                    ? "Locked. Requires balance < 10 credits and Drip Tank on cooldown."
                    : purchaseTimeLeft > 0
                    ? `Purchase cooldown active. Next refill in ${formatTime(purchaseTimeLeft)}.`
                    : "Unlocked! Secure a single instant refill pack."}
                </p>
              </div>
              {isStoreUnlocked && purchaseTimeLeft === 0 ? (
                <Link
                  href="/forge/store"
                  className="rounded-lg bg-neon px-3.5 py-2 text-xs font-medium text-white shadow-glow hover:bg-neonSoft transition"
                >
                  Enter Store
                </Link>
              ) : (
                <button
                  disabled
                  className="rounded-lg border border-edge bg-ink/50 px-3.5 py-2 text-xs font-medium text-gray-600 cursor-not-allowed"
                >
                  Enter Store
                </button>
              )}
            </div>
          </div>
        );
      })()}
    </div>
  );
}

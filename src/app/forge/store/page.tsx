import { redirect } from "next/navigation";
import Link from "@/components/Link";
import { currentUser } from "@/lib/firebase/session";
import { listBundles, bundleToPublic } from "@/lib/credits/bundles";
import { stripeConfigured } from "@/lib/payments/stripe";
import { ensureHydrated } from "@/lib/store";
import { getUserCredits } from "@/lib/credits";
import { CreditBundles } from "@/components/CreditBundles";

/**
 * Instant Refill Store page.
 * Shows purchase packages. Auth-guarded.
 */
export const dynamic = "force-dynamic";

export default async function StorePage() {
  const user = await currentUser();
  if (!user) redirect("/login");

  await ensureHydrated();
  const credits = getUserCredits(user.uid);

  // Scarcity Lock: Store is only accessible when dry (< 10) AND drip is not available
  const isDripAvailable = credits.isDripAvailable;
  const isUnlocked = credits.creditsRemaining < 10 && !isDripAvailable;

  if (!isUnlocked) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center">
        {/* Holographic glowing Padlock */}
        <div className="relative mx-auto flex h-24 w-24 items-center justify-center rounded-full bg-panelMuted border border-edge/80 mb-6 shadow-[0_0_40px_rgba(255,92,168,0.15)] text-ur animate-pulse">
          <svg className="w-10 h-10 filter drop-shadow-[0_0_8px_rgba(255,92,168,0.5)]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
          </svg>
        </div>

        <h1 className="text-xl font-bold text-white mb-2">Emergency Refills Locked</h1>
        <p className="text-xs text-gray-500 mb-8 max-w-sm mx-auto leading-relaxed">
          Premium instant credit packs bypass the drip queue but are restricted to players who are critically low on credits and waiting for a refill.
        </p>

        {/* Requirements Checklist */}
        <div className="w-full rounded-xl border border-edge bg-panel p-5 text-left mb-8 shadow-inner">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-gray-500 mb-4">
            Required Safety Protocol
          </h3>
          <div className="space-y-4 text-xs">
            {/* Condition 1 */}
            <div className="flex items-center justify-between border-b border-edge pb-3">
              <div>
                <p className="font-semibold text-gray-200">Balance Critically Dry</p>
                <p className="text-[10px] text-gray-500 mt-0.5">Wallet balance must be under 10 credits</p>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-mono text-gray-400">
                  {credits.creditsRemaining} / 10
                </span>
                {credits.creditsRemaining < 10 ? (
                  <span className="text-green-400 font-bold">✓</span>
                ) : (
                  <span className="text-ur font-bold">✗</span>
                )}
              </div>
            </div>

            {/* Condition 2 */}
            <div className="flex items-center justify-between pt-1">
              <div>
                <p className="font-semibold text-gray-200">Drip Refill in Progress</p>
                <p className="text-[10px] text-gray-500 mt-0.5">Refill station must be on active cooldown</p>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-mono text-gray-400">
                  {isDripAvailable ? "Ready" : "Active"}
                </span>
                {!isDripAvailable ? (
                  <span className="text-green-400 font-bold">✓</span>
                ) : (
                  <span className="text-ur font-bold">✗</span>
                )}
              </div>
            </div>
          </div>
        </div>

        <Link
          href="/forge/credits"
          className="inline-flex items-center gap-1.5 rounded-lg bg-neon px-5 py-2.5 text-xs font-medium text-white shadow-glow hover:bg-neonSoft transition"
        >
          ← Return to Drip Station
        </Link>
      </div>
    );
  }

  // Calculate purchase cooldown time left in seconds
  const cooldownRemainingSeconds = credits.nextPurchaseTime > 0
    ? Math.max(0, Math.ceil((credits.nextPurchaseTime - Date.now()) / 1000))
    : 0;

  const bundles = listBundles().map(bundleToPublic) as Array<{
    id: string;
    name: string;
    description: string;
    credits: number;
    priceCents: number;
    currency: string;
  }>;

  return (
    <div className="mx-auto max-w-4xl px-4 py-10">
      <div className="border-b border-edge pb-5 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-white">Instant Refill Store</h1>
          <p className="mt-1 text-sm text-gray-400">
            Skip the drip queue. Purchase premium instant credit packs.
          </p>
        </div>
        <Link
          href="/forge/credits"
          className="rounded-lg border border-edge bg-panel px-4 py-2 text-xs text-gray-300 hover:text-white transition"
        >
          ← Drip Station
        </Link>
      </div>

      <div className="mt-6">
        <CreditBundles
          bundles={bundles}
          checkoutAvailable={stripeConfigured()}
          cooldownRemainingSeconds={cooldownRemainingSeconds}
        />
      </div>

      <div className="mt-12 text-center text-xs text-gray-600 border-t border-edge/60 pt-6">
        <p>Premium instant refill packs grant immediate credits up to your maximum wallet limit.</p>
        <p className="mt-1">All payments are securely processed by Stripe.</p>
      </div>
    </div>
  );
}

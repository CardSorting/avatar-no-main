import { redirect } from "next/navigation";
import { currentUser } from "@/lib/firebase/session";
import { getUserCredits } from "@/lib/credits";
import { listBundles, bundleToPublic } from "@/lib/credits/bundles";
import { stripeConfigured } from "@/lib/payments/stripe";
import { ensureHydrated } from "@/lib/store";
import { CreditBundles } from "@/components/CreditBundles";

/**
 * Forge credits page. Replaces ForgeLive :credits (/forge/credits).
 * Shows the balance + purchasable bundles. Auth-guarded.
 */
export const dynamic = "force-dynamic";

export default async function CreditsPage() {
  const user = await currentUser();
  if (!user) redirect("/login");

  await ensureHydrated();
  const credits = getUserCredits(user.uid);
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
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Credits</h1>
          <p className="mt-1 text-sm text-gray-400">Top off your balance for forge pulls and bids.</p>
        </div>
        <div className="text-right">
          <p className="text-xs text-gray-500">Balance</p>
          <p className="text-2xl font-semibold text-gold">{credits.creditsRemaining.toLocaleString()}</p>
          <p className="text-[11px] text-gray-600">limit {credits.creditsLimit.toLocaleString()}</p>
        </div>
      </div>

      <CreditBundles bundles={bundles} checkoutAvailable={stripeConfigured()} />
    </div>
  );
}

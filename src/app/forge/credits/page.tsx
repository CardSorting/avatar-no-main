import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth/session";
import { getUserCredits } from "@/lib/credits";
import { ensureHydrated } from "@/lib/store";
import { DripStation } from "@/components/DripStation";
import { BRAND, brandTitle } from "@/lib/branding";
import { safeCallbackUrl } from "@/lib/auth/validation";

export const metadata: Metadata = {
  title: brandTitle("Drip Station"),
  description: `Claim free credits on ${BRAND.name} for forge pulls and marketplace bids.`,
};

/**
 * Forge credits page. Replaces ForgeLive :credits (/forge/credits).
 * Focuses entirely on the time-based Drip Refill model. Auth-guarded.
 */
export const dynamic = "force-dynamic";

export default async function CreditsPage({
  searchParams,
}: {
  searchParams: Promise<{ returnTo?: string }>;
}) {
  const params = await searchParams;
  const returnTo = typeof params.returnTo === "string"
    ? safeCallbackUrl(params.returnTo, "/forge")
    : null;
  const walletPath = returnTo
    ? `/forge/credits?returnTo=${encodeURIComponent(returnTo)}`
    : "/forge/credits";
  const user = await currentUser();
  if (!user) redirect(`/login?callbackUrl=${encodeURIComponent(walletPath)}`);

  await ensureHydrated();
  const credits = getUserCredits(user.uid);

  return (
    <div className="mx-auto max-w-4xl px-4 py-10">
      <div className="border-b border-edge pb-5">
        <h1 className="text-2xl font-semibold text-white">Drip Station</h1>
        <p className="mt-1 text-sm text-gray-400">
          Claim free credits periodically to fuel your {BRAND.name} forge pulls and bids.
        </p>
      </div>

      <DripStation initialCredits={credits} returnTo={returnTo} walletKey={user.uid} />
    </div>
  );
}

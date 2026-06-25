import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { brandTitle } from "@/lib/branding";
import { currentUser } from "@/lib/firebase/session";
import { getUserCredits } from "@/lib/credits";
import { ensureHydrated } from "@/lib/store";
import { StudioWizard } from "@/components/studio/StudioWizard";

export const metadata: Metadata = {
  title: brandTitle("Create"),
};

export const dynamic = "force-dynamic";

export default async function StudioCreatePage() {
  await ensureHydrated();
  const user = await currentUser();
  if (!user) redirect("/login");

  const { creditsRemaining } = getUserCredits(user.uid);

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <h1 className="text-2xl font-semibold">Create your collection</h1>
      <p className="mt-1 text-sm text-gray-400">
        Photo → headshot PFP → customize → launch with recipe
      </p>
      <div className="mt-8">
        <StudioWizard initialCredits={creditsRemaining} />
      </div>
    </div>
  );
}

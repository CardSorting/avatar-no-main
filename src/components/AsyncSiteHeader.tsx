import { currentUser } from "@/lib/auth/session";
import { getUserCredits } from "@/lib/credits";
import { ensureHydrated } from "@/lib/store";
import { BrandLogo } from "./BrandLogo";
import { SiteHeader } from "./SiteHeader";

/** Streams viewer-specific header data without blocking the page shell. */
export async function AsyncSiteHeader() {
  const user = await currentUser();
  let creditsRemaining: number | null = null;
  if (user) {
    await ensureHydrated();
    creditsRemaining = getUserCredits(user.uid).creditsRemaining;
  }
  return <SiteHeader user={user} creditsRemaining={creditsRemaining} />;
}

/** Dimensionally stable fallback used while session/account data resolves. */
export function SiteHeaderSkeleton() {
  return (
    <header className="sticky top-0 z-20 border-b border-edge bg-ink/80 backdrop-blur" aria-hidden>
      <div className="relative mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
        <BrandLogo size="md" />
        <div className="flex items-center gap-4">
          <div className="hidden items-center gap-6 sm:flex">
            {Array.from({ length: 5 }, (_, index) => (
              <span key={index} className="h-3 w-12 animate-pulse rounded bg-panelMuted motion-reduce:animate-none" />
            ))}
          </div>
          <span className="h-8 w-20 animate-pulse rounded-md bg-panelMuted motion-reduce:animate-none" />
        </div>
      </div>
    </header>
  );
}

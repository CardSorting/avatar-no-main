import Link from "@/components/Link";
import type { SessionUser } from "@/lib/types";
import { BrandLogo } from "./BrandLogo";
import { SiteNav } from "./SiteNav";

/** Top navigation. Replaces the nav region of app.html.heex / landing layout. */
export function SiteHeader({
  user,
  creditsRemaining,
}: {
  user: SessionUser | null;
  creditsRemaining: number | null;
}) {
  return (
    <header className="sticky top-0 z-20 border-b border-edge bg-ink/80 backdrop-blur">
      <div className="relative mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
        <Link href="/" className="flex items-center gap-2">
          <BrandLogo size="md" />
        </Link>
        <SiteNav user={user} creditsRemaining={creditsRemaining} />
      </div>
    </header>
  );
}

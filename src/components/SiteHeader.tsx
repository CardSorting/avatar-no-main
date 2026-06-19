import Link from "next/link";
import type { SessionUser } from "@/lib/types";
import { AuthButtons } from "./AuthButtons";
import { CreditBalanceBadge } from "./CreditBalanceBadge";

/** Top navigation. Replaces the nav region of app.html.heex / landing layout. */
export function SiteHeader({
  user,
  creditsRemaining,
}: {
  user: SessionUser | null;
  creditsRemaining: number | null;
}) {
  const nav = [
    { href: "/", label: "Home" },
    { href: "/forge", label: "Forge" },
    ...(user ? [{ href: "/forge/collection", label: "My avatars" }] : []),
    { href: "/forge/credits", label: "Drip Station" },
    { href: "/marketplace", label: "Marketplace" },
  ];
  return (
    <header className="sticky top-0 z-20 border-b border-edge bg-ink/80 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
        <Link href="/" className="flex items-center gap-2">
          <span className="text-lg font-semibold tracking-tight text-neonSoft">Galx</span>
          <span className="text-xs uppercase tracking-[0.2em] text-gray-500">Avatar Forge</span>
        </Link>
        <nav className="hidden items-center gap-6 text-sm text-gray-300 sm:flex">
          {nav.map((n) => (
            <Link key={n.href} href={n.href} className="hover:text-white">
              {n.label}
            </Link>
          ))}
        </nav>
        <div className="flex items-center gap-4">
          {user && creditsRemaining !== null && (
            <CreditBalanceBadge credits={creditsRemaining} size="sm" />
          )}
          <AuthButtons user={user} />
        </div>
      </div>
    </header>
  );
}

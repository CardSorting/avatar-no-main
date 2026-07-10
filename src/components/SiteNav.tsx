"use client";

import Link from "@/components/Link";
import { useState } from "react";
import { usePathname } from "next/navigation";
import type { SessionUser } from "@/lib/types";
import { AuthButtons } from "./AuthButtons";
import { CreditBalanceBadge } from "./CreditBalanceBadge";
import { LinkPendingIndicator } from "./LinkPendingIndicator";

const NAV: Array<{ href: string; label: string; signedInOnly?: boolean; mobileOnly?: boolean }> = [
  { href: "/", label: "Home" },
  { href: "/forge", label: "Forge" },
  { href: "/studio", label: "Studio" },
  { href: "/studio/discover", label: "Discover" },
  { href: "/studio/portfolio", label: "My studio", signedInOnly: true },
  { href: "/forge/collection", label: "My avatars", signedInOnly: true },
  { href: "/forge/credits", label: "Drip Station" },
  { href: "/marketplace", label: "Marketplace" },
  { href: "/account", label: "Account", signedInOnly: true, mobileOnly: true },
];

/** Responsive navigation with mobile drawer — standard app shell pattern. */
export function SiteNav({
  user,
  creditsRemaining,
}: {
  user: SessionUser | null;
  creditsRemaining: number | null;
}) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const links = NAV.filter((n) => !n.signedInOnly || user);
  const activeHref = links
    .map((link) => link.href)
    .filter((href) => pathname === href || (href !== "/" && pathname.startsWith(`${href}/`)))
    .sort((a, b) => b.length - a.length)[0];

  return (
    <>
      <nav className="hidden items-center gap-6 text-sm text-gray-300 sm:flex" aria-label="Main">
        {links.filter((n) => !n.mobileOnly).map((n) => (
          <Link
            key={n.href}
            href={n.href}
            aria-current={activeHref === n.href ? "page" : undefined}
            className={`inline-flex items-center gap-1.5 transition hover:text-white ${activeHref === n.href ? "text-white" : ""}`}
          >
            {n.label}
            <LinkPendingIndicator />
          </Link>
        ))}
      </nav>

      <div className="flex items-center gap-3 sm:gap-4">
        {user && creditsRemaining !== null && (
          <CreditBalanceBadge credits={creditsRemaining} walletKey={user.uid} size="sm" />
        )}
        <AuthButtons user={user} />
        <button
          type="button"
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-edge text-gray-300 transition hover:border-neon hover:text-white sm:hidden"
          aria-expanded={open}
          aria-controls="mobile-nav"
          aria-label={open ? "Close menu" : "Open menu"}
          onClick={() => setOpen((v) => !v)}
        >
          {open ? "✕" : "☰"}
        </button>
      </div>

      {open && (
        <div
          id="mobile-nav"
          className="absolute inset-x-0 top-full border-b border-edge bg-ink/95 backdrop-blur-md sm:hidden"
        >
          <nav className="mx-auto flex max-w-6xl flex-col px-4 py-3" aria-label="Mobile">
            {links.map((n) => (
              <Link
                key={n.href}
                href={n.href}
                aria-current={activeHref === n.href ? "page" : undefined}
                onClick={() => setOpen(false)}
                className={`flex items-center justify-between rounded-lg px-2 py-3 text-sm transition hover:bg-panel hover:text-white ${activeHref === n.href ? "bg-panel text-white" : "text-gray-300"}`}
              >
                {n.label}
                <LinkPendingIndicator />
              </Link>
            ))}
          </nav>
        </div>
      )}
    </>
  );
}

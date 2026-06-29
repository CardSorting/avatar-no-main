"use client";

import Link from "@/components/Link";
import { useState } from "react";
import type { SessionUser } from "@/lib/types";
import { AuthButtons } from "./AuthButtons";
import { CreditBalanceBadge } from "./CreditBalanceBadge";

const NAV: Array<{ href: string; label: string; signedInOnly?: boolean }> = [
  { href: "/", label: "Home" },
  { href: "/forge", label: "Forge" },
  { href: "/studio", label: "Studio" },
  { href: "/studio/discover", label: "Discover" },
  { href: "/studio/portfolio", label: "My studio", signedInOnly: true },
  { href: "/forge/collection", label: "My avatars", signedInOnly: true },
  { href: "/forge/credits", label: "Drip Station" },
  { href: "/marketplace", label: "Marketplace" },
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
  const links = NAV.filter((n) => !n.signedInOnly || user);

  return (
    <>
      <nav className="hidden items-center gap-6 text-sm text-gray-300 sm:flex" aria-label="Main">
        {links.map((n) => (
          <Link key={n.href} href={n.href} className="transition hover:text-white">
            {n.label}
          </Link>
        ))}
      </nav>

      <div className="flex items-center gap-3 sm:gap-4">
        {user && creditsRemaining !== null && (
          <CreditBalanceBadge credits={creditsRemaining} size="sm" />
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
                onClick={() => setOpen(false)}
                className="rounded-lg px-2 py-3 text-sm text-gray-300 transition hover:bg-panel hover:text-white"
              >
                {n.label}
              </Link>
            ))}
          </nav>
        </div>
      )}
    </>
  );
}

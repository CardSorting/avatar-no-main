import Link from "@/components/Link";
import { BRAND, brandCopyright } from "@/lib/branding";
import { BrandLogo } from "./BrandLogo";

type FooterLink = { href: string; label: string };

const FOOTER_COLUMNS: Array<{ title: string; links: FooterLink[] }> = [
  {
    title: "Product",
    links: [
      { href: "/forge", label: "Forge" },
      { href: "/forge/collection", label: "My avatars" },
      { href: "/forge/credits", label: "Drip Station" },
      { href: "/marketplace", label: "Marketplace" },
      { href: "/marketplace/sell", label: "List for sale" },
    ],
  },
  {
    title: "Discover",
    links: [
      { href: "/#explore", label: "Featured banner" },
      { href: "/#live", label: "Live pulls" },
      { href: "/#catalog", label: "Character catalog" },
      { href: "/#rates", label: "Drop rates" },
      { href: "/#faq", label: "FAQ" },
    ],
  },
  {
    title: "Account",
    links: [
      { href: "/login", label: "Sign in" },
      { href: "/marketplace/my", label: "My bids & listings" },
    ],
  },
  {
    title: "Legal",
    links: [
      { href: "/legal/terms", label: "Terms of Service" },
      { href: "/legal/privacy", label: "Privacy Policy" },
      { href: "/legal/marketplace", label: "Marketplace Rules" },
    ],
  },
];

const LEGAL_BAR: FooterLink[] = [
  { href: "/legal/terms", label: "Terms" },
  { href: "/legal/privacy", label: "Privacy" },
  { href: "/legal/marketplace", label: "Marketplace Rules" },
];

function FooterLinkList({ links }: { links: FooterLink[] }) {
  return (
    <ul className="mt-4 space-y-3">
      {links.map((link) => (
        <li key={link.href}>
          <Link
            href={link.href}
            className="text-sm text-gray-500 transition hover:text-white"
          >
            {link.label}
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** Site footer — multi-column product nav, discover anchors, legal bar (marketplace / SaaS standard). */
export function SiteFooter() {
  return (
    <footer className="border-t border-edge bg-ink" aria-label="Site footer">
      <div className="mx-auto max-w-6xl px-4 py-12 lg:py-14">
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-12 lg:gap-8">
          <div className="sm:col-span-2 lg:col-span-4">
            <Link href="/" className="inline-block">
              <BrandLogo size="lg" showTagline />
            </Link>
            <p className="mt-4 max-w-xs text-sm leading-relaxed text-gray-500">{BRAND.description}</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link
                href="/forge"
                className="inline-flex items-center rounded-lg bg-neon px-4 py-2 text-xs font-semibold text-white shadow-glow transition hover:bg-neonSoft"
              >
                Open the Forge
              </Link>
              <Link
                href="/marketplace"
                className="inline-flex items-center rounded-lg border border-edge px-4 py-2 text-xs font-semibold text-gray-300 transition hover:border-neon hover:text-white"
              >
                Browse Marketplace
              </Link>
            </div>
          </div>

          {FOOTER_COLUMNS.map((column) => (
            <div key={column.title} className="lg:col-span-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-gray-400">{column.title}</p>
              <nav aria-label={column.title}>
                <FooterLinkList links={column.links} />
              </nav>
            </div>
          ))}
        </div>

        <div className="mt-12 border-t border-edge pt-8">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-gray-600">{brandCopyright()}. All rights reserved.</p>
            <nav aria-label="Legal" className="flex flex-wrap items-center gap-x-1 gap-y-2 text-xs">
              {LEGAL_BAR.map((link, i) => (
                <span key={link.href} className="inline-flex items-center">
                  {i > 0 && <span className="mx-2 text-gray-700" aria-hidden>·</span>}
                  <Link href={link.href} className="text-gray-500 transition hover:text-gray-300">
                    {link.label}
                  </Link>
                </span>
              ))}
            </nav>
          </div>
          <p className="mt-4 max-w-3xl text-[11px] leading-relaxed text-gray-600">
            {BRAND.name} avatars are digital collectibles for use within the platform. Drop rates, pity,
            and spark rules are disclosed in the Forge. Credits have no cash value and are non-refundable
            except where required by law.
          </p>
        </div>
      </div>
    </footer>
  );
}

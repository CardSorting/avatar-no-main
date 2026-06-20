import Link from "next/link";
import { BRAND, brandCopyright } from "@/lib/branding";
import { BrandLogo } from "./BrandLogo";

/** Footer with product + legal links. */
export function SiteFooter() {
  return (
    <footer className="border-t border-edge bg-ink">
      <div className="mx-auto max-w-6xl px-4 py-10">
        <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
          <div className="lg:col-span-2">
            <BrandLogo size="lg" showTagline />
            <p className="mt-3 max-w-sm text-sm leading-relaxed text-gray-500">{BRAND.description}</p>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-gray-400">Product</p>
            <nav className="mt-3 flex flex-col gap-2 text-sm text-gray-500">
              <Link href="/forge" className="hover:text-gray-300">
                Forge
              </Link>
              <Link href="/forge/collection" className="hover:text-gray-300">
                My avatars
              </Link>
              <Link href="/forge/credits" className="hover:text-gray-300">
                Drip Station
              </Link>
              <Link href="/marketplace" className="hover:text-gray-300">
                Marketplace
              </Link>
            </nav>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-gray-400">Legal</p>
            <nav className="mt-3 flex flex-col gap-2 text-sm text-gray-500">
              <Link href="/legal/terms" className="hover:text-gray-300">
                Terms
              </Link>
              <Link href="/legal/privacy" className="hover:text-gray-300">
                Privacy
              </Link>
              <Link href="/legal/marketplace" className="hover:text-gray-300">
                Marketplace Rules
              </Link>
            </nav>
          </div>
        </div>
        <p className="mt-8 border-t border-edge pt-6 text-xs text-gray-600">{brandCopyright()}</p>
      </div>
    </footer>
  );
}

import Link from "next/link";

/** Footer with legal links. Mirrors LegalLive routes (/legal/*). */
export function SiteFooter() {
  return (
    <footer className="border-t border-edge bg-ink">
      <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-6 text-xs text-gray-500 sm:flex-row sm:items-center sm:justify-between">
        <span>© {new Date().getFullYear()} Galx — Avatar Forge. Migrated to Next.js.</span>
        <nav className="flex gap-4">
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
    </footer>
  );
}

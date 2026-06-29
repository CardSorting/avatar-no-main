import Link from "@/components/Link";

const LINKS = [
  { href: "/studio", label: "Browse" },
  { href: "/studio/discover", label: "Public feed" },
  { href: "/studio/create", label: "Create" },
  { href: "/studio/portfolio", label: "Portfolio" },
] as const;

export function StudioNav() {
  return (
    <nav
      className="border-b border-edge bg-ink/50"
      aria-label="Studio"
    >
      <div className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-4 py-2">
        {LINKS.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            className="shrink-0 rounded-lg px-3 py-1.5 text-sm text-gray-400 transition hover:bg-panel hover:text-white"
          >
            {link.label}
          </Link>
        ))}
      </div>
    </nav>
  );
}

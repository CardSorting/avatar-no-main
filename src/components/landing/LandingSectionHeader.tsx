import Link from "@/components/Link";

/** Shared section header pattern (OpenSea-style title + optional action link). */
export function LandingSectionHeader({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  action?: { href: string; label: string };
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="max-w-2xl">
        {eyebrow && (
          <p className="text-[10px] font-semibold uppercase tracking-[0.25em] text-neonSoft">{eyebrow}</p>
        )}
        <h2 className={`font-semibold text-white ${eyebrow ? "mt-2 text-xl" : "text-lg"}`}>{title}</h2>
        {description && <p className="mt-2 text-sm leading-relaxed text-gray-500">{description}</p>}
      </div>
      {action && (
        <Link href={action.href} className="shrink-0 text-sm text-neonSoft transition hover:text-white">
          {action.label} →
        </Link>
      )}
    </div>
  );
}

import { BRAND } from "@/lib/branding";

/** Consistent GALX wordmark — matches pack reveal typography. */
export function BrandLogo({
  size = "md",
  showTagline = false,
  className = "",
}: {
  size?: "sm" | "md" | "lg";
  showTagline?: boolean;
  className?: string;
}) {
  const nameSize =
    size === "lg"
      ? "text-2xl sm:text-3xl"
      : size === "sm"
        ? "text-sm"
        : "text-lg";

  return (
    <div className={className}>
      <span
        className={`${nameSize} font-black tracking-[0.2em] text-neonSoft`}
        aria-label={BRAND.name}
      >
        {BRAND.name}
      </span>
      {showTagline && (
        <p className="mt-0.5 text-[10px] uppercase tracking-[0.2em] text-gray-500">{BRAND.tagline}</p>
      )}
    </div>
  );
}

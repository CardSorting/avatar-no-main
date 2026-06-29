import Link from "@/components/Link";
import { LandingSectionHeader } from "./LandingSectionHeader";

const PILLARS = [
  {
    icon: "◆",
    title: "Forge",
    subtitle: "Sealed-case gacha",
    body: "Open packs from limited print runs. Weighted tiers, pity, spark, and SR-floor guarantees keep odds transparent.",
    href: "/forge",
    cta: "Open packs",
  },
  {
    icon: "✦",
    title: "Generate",
    subtitle: "Prompt-led AI avatars",
    body: "Each pull mints a unique instance from a (character, variation) recipe. Watch live generation on the reveal screen.",
    href: "/forge/collection",
    cta: "My avatars",
  },
  {
    icon: "◎",
    title: "Trade",
    subtitle: "Character hub auctions",
    body: "Browse, bid, and sell on collection-first pages with floor price and sale history—not seller storefronts.",
    href: "/marketplace",
    cta: "Explore marketplace",
  },
] as const;

export function LandingPillars() {
  return (
    <section id="how-it-works" className="scroll-mt-28 mt-14">
      <LandingSectionHeader
        eyebrow="Product loop"
        title="Forge → Generate → Trade"
        description="The same three surfaces power every collector session—mirroring familiar gacha and NFT marketplace flows."
      />
      <div className="grid gap-4 md:grid-cols-3">
        {PILLARS.map((p) => (
          <article
            key={p.title}
            className="group flex flex-col rounded-2xl border border-edge bg-panel p-6 transition hover:border-neon/50 hover:shadow-glow"
          >
            <div className="flex items-start justify-between gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-neon/30 bg-neon/10 text-lg text-neonSoft">
                {p.icon}
              </span>
              <span className="text-[10px] font-semibold uppercase tracking-wider text-gray-600">{p.subtitle}</span>
            </div>
            <h3 className="mt-4 text-lg font-semibold text-white">{p.title}</h3>
            <p className="mt-2 flex-1 text-sm leading-relaxed text-gray-500">{p.body}</p>
            <Link
              href={p.href}
              className="mt-5 inline-flex text-sm font-medium text-neonSoft transition group-hover:text-white"
            >
              {p.cta} →
            </Link>
          </article>
        ))}
      </div>
    </section>
  );
}

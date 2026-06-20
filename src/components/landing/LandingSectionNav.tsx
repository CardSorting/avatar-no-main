"use client";

import { useEffect, useState } from "react";

const SECTIONS = [
  { id: "landing-hero", label: "Overview" },
  { id: "live", label: "Live" },
  { id: "explore", label: "Explore" },
  { id: "catalog", label: "Catalog" },
  { id: "rates", label: "Rates" },
  { id: "marketplace", label: "Market" },
  { id: "faq", label: "FAQ" },
] as const;

/** Sticky in-page nav with scroll spy — Stripe / SaaS landing pattern. */
export function LandingSectionNav() {
  const [active, setActive] = useState<string>(SECTIONS[0].id);

  useEffect(() => {
    const elements = SECTIONS.map((s) => document.getElementById(s.id)).filter(Boolean) as HTMLElement[];
    if (elements.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        if (visible[0]?.target.id) setActive(visible[0].target.id);
      },
      { rootMargin: "-30% 0px -55% 0px", threshold: [0, 0.25, 0.5] },
    );

    for (const el of elements) observer.observe(el);
    return () => observer.disconnect();
  }, []);

  function scrollTo(id: string) {
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  return (
    <nav
      className="sticky top-[53px] z-[15] border-b border-edge/80 bg-ink/90 backdrop-blur-md"
      aria-label="Page sections"
    >
      <div className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-4 py-2 scrollbar-none">
        {SECTIONS.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => scrollTo(s.id)}
            className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
              active === s.id
                ? "bg-neon/20 text-white ring-1 ring-neon/40"
                : "text-gray-500 hover:bg-panel hover:text-gray-200"
            }`}
          >
            {s.label}
          </button>
        ))}
      </div>
    </nav>
  );
}

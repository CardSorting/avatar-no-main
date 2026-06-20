"use client";

import { useState } from "react";

const FAQ = [
  {
    q: "What is the featured banner?",
    a: "Three character collections rotate on a fixed timer (default 24 hours). Pack pulls draw only from the featured banner with category rate-ups and a spotlight character boost. When featured cases sell out, off-banner stock remains until the next rotation.",
  },
  {
    q: "What happens when I open a pack?",
    a: "You spend credits to pull from sealed inventory. The system picks a (character, variation) pair from live stock, mints a unique avatar instance, and queues AI generation. You watch progress on the pack reveal screen.",
  },
  {
    q: "What are UR, SSR, SR, and R?",
    a: "Rarity tiers with disclosed base rates (UR ~1%, SSR ~4%, SR ~15%, R ~80%). Higher tiers map to signature and ascended print runs inside each character's sealed booster case.",
  },
  {
    q: "How do pity and spark work?",
    a: "Soft pity ramps rare weights over time. Hard pity guarantees SSR+ at 90 pulls and UR at 200. Spark guarantees SSR+ every 10 pulls without SSR+, and the SR floor guarantees SR+ on the same cadence.",
  },
  {
    q: "How is the marketplace organized?",
    a: "Every listing lives on a character hub—like an OpenSea collection page. You browse by character, see floor price and active auctions, and bid with credit escrow. There are no seller storefront URLs.",
  },
  {
    q: "How do I get credits?",
    a: "Visit the Drip Station for free periodic refills and credit bundles. Packs cost a fixed credit amount shown in the Forge before you pull.",
  },
] as const;

/** Collapsible FAQ — reduces friction before first pull (marketplace home pattern). */
export function LandingFaq() {
  const [open, setOpen] = useState<number | null>(0);

  return (
    <section id="faq" className="scroll-mt-28 mt-14">
      <p className="text-[10px] font-semibold uppercase tracking-[0.25em] text-neonSoft">FAQ</p>
      <h2 className="mt-2 text-xl font-semibold text-white">Common questions</h2>
      <p className="mt-2 text-sm text-gray-500">Everything you need before your first pull or bid.</p>

      <div className="mt-6 divide-y divide-edge rounded-2xl border border-edge bg-panel">
        {FAQ.map((item, i) => {
          const isOpen = open === i;
          return (
            <div key={item.q}>
              <button
                type="button"
                onClick={() => setOpen(isOpen ? null : i)}
                aria-expanded={isOpen}
                className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left transition hover:bg-ink/30"
              >
                <span className="text-sm font-medium text-white">{item.q}</span>
                <span className="shrink-0 text-neonSoft">{isOpen ? "−" : "+"}</span>
              </button>
              {isOpen && (
                <div className="px-5 pb-4 text-sm leading-relaxed text-gray-500">{item.a}</div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

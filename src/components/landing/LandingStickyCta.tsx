"use client";

import Link from "@/components/Link";
import { useEffect, useState } from "react";

/** Mobile sticky CTA — common gacha / f2p conversion pattern. */
export function LandingStickyCta({
  packCost,
  signedIn,
}: {
  packCost: number;
  signedIn: boolean;
}) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const hero = document.getElementById("landing-hero");
    if (!hero) return;

    const observer = new IntersectionObserver(
      ([entry]) => setVisible(!entry.isIntersecting),
      { threshold: 0, rootMargin: "-40px 0px 0px 0px" },
    );
    observer.observe(hero);
    return () => observer.disconnect();
  }, []);

  if (!visible) return null;

  return (
    <div className="fixed inset-x-0 bottom-0 z-30 border-t border-edge bg-ink/95 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-md md:hidden">
      <div className="mx-auto flex max-w-lg items-center gap-2">
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-medium text-white">Ready to pull?</p>
          <p className="text-[11px] text-gray-500">{packCost.toLocaleString()} credits per pack</p>
        </div>
        <Link
          href="/marketplace"
          className="shrink-0 rounded-xl border border-edge px-3 py-2.5 text-xs font-medium text-gray-300"
        >
          Market
        </Link>
        <Link
          href={signedIn ? "/forge" : "/login"}
          className="shrink-0 rounded-xl bg-neon px-5 py-2.5 text-sm font-semibold text-white shadow-glow"
        >
          {signedIn ? "Forge" : "Sign in"}
        </Link>
      </div>
    </div>
  );
}

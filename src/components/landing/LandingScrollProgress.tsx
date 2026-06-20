"use client";

import { useEffect, useState } from "react";

/** Thin top progress bar — familiar long-page scroll affordance. */
export function LandingScrollProgress() {
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    function onScroll() {
      const doc = document.documentElement;
      const scrollable = doc.scrollHeight - doc.clientHeight;
      setProgress(scrollable > 0 ? (window.scrollY / scrollable) * 100 : 0);
    }

    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <div
      className="pointer-events-none fixed inset-x-0 top-0 z-[25] h-0.5 origin-left bg-neon transition-transform duration-150"
      style={{ transform: `scaleX(${progress / 100})` }}
      aria-hidden
    />
  );
}

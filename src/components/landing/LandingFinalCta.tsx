import Link from "@/components/Link";
import { BRAND } from "@/lib/branding";
import type { SessionUser } from "@/lib/types";

/** Full-width closing CTA — conversion band before FAQ (SaaS / game landing standard). */
export function LandingFinalCta({
  packCost,
  user,
}: {
  packCost: number;
  user: SessionUser | null;
}) {
  return (
    <section className="scroll-mt-28 mt-14 overflow-hidden rounded-2xl border border-neon/25 bg-gradient-to-br from-neon/15 via-panel to-ink shadow-glow">
      <div className="relative px-8 py-12 text-center sm:px-12">
        <div className="landing-grid absolute inset-0 opacity-20" aria-hidden />
        <div className="relative">
          <p className="text-[10px] font-semibold uppercase tracking-[0.3em] text-neonSoft">
            Join {BRAND.name}
          </p>
          <h2 className="mt-3 text-2xl font-semibold text-white sm:text-3xl">
            Your next avatar is one pull away.
          </h2>
          <p className="mx-auto mt-3 max-w-lg text-sm leading-relaxed text-gray-400">
            Sealed-case gacha, live AI forging, and character hub trading—all in one collector loop.
            Packs start at {packCost.toLocaleString()} credits.
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Link
              href={user ? "/forge" : "/login"}
              className="rounded-xl bg-neon px-8 py-3 text-sm font-semibold text-white shadow-glow transition hover:bg-neonSoft"
            >
              {user ? "Open the Forge" : "Sign in & pull"}
            </Link>
            <Link
              href="/forge/credits"
              className="rounded-xl border border-edge bg-ink/40 px-8 py-3 text-sm font-semibold text-gray-100 transition hover:border-neon"
            >
              Get credits
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}

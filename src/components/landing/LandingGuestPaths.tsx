import Link from "@/components/Link";
import type { SessionUser } from "@/lib/types";

const GUEST_STEPS = [
  { n: "1", label: "Sign in", href: "/login", detail: "Google account" },
  { n: "2", label: "Get credits", href: "/forge/credits", detail: "Drip Station refill" },
  { n: "3", label: "Open packs", href: "/forge", detail: "Forge pulls" },
  { n: "4", label: "Trade", href: "/marketplace", detail: "Character hubs" },
] as const;

/** Quick-start path cards — mirrors marketplace guest onboarding pattern. */
export function LandingGuestPaths({ user }: { user: SessionUser | null }) {
  if (user) {
    return (
      <section className="mt-14 rounded-2xl border border-neon/20 bg-neon/5 p-6 sm:p-8">
        <p className="text-[10px] font-semibold uppercase tracking-[0.25em] text-neonSoft">Welcome back</p>
        <h2 className="mt-2 text-lg font-semibold text-white">Pick up where you left off</h2>
        <div className="mt-5 flex flex-wrap gap-3">
          <QuickLink href="/forge" primary>
            Continue in Forge
          </QuickLink>
          <QuickLink href="/forge/collection">My avatars</QuickLink>
          <QuickLink href="/marketplace">Marketplace</QuickLink>
          <QuickLink href="/marketplace/my">My activity</QuickLink>
        </div>
      </section>
    );
  }

  return (
    <section className="mt-14">
      <p className="text-[10px] font-semibold uppercase tracking-[0.25em] text-neonSoft">Get started</p>
      <h2 className="mt-2 text-xl font-semibold text-white">New here? Follow the collector path</h2>
      <ol className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {GUEST_STEPS.map((step) => (
          <li key={step.n}>
            <Link
              href={step.href}
              className="group flex h-full flex-col rounded-xl border border-edge bg-panel p-4 transition hover:border-neon"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-full border border-neon/40 bg-neon/10 text-xs font-semibold text-neonSoft">
                {step.n}
              </span>
              <span className="mt-3 font-medium text-white group-hover:text-neonSoft">{step.label}</span>
              <span className="mt-1 text-xs text-gray-500">{step.detail}</span>
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}

function QuickLink({
  href,
  children,
  primary,
}: {
  href: string;
  children: React.ReactNode;
  primary?: boolean;
}) {
  return (
    <Link
      href={href}
      className={`rounded-xl px-4 py-2.5 text-sm font-medium transition ${
        primary
          ? "bg-neon text-white shadow-glow hover:bg-neonSoft"
          : "border border-edge text-gray-200 hover:border-neon"
      }`}
    >
      {children}
    </Link>
  );
}

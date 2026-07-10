type PageSkeletonProps = {
  variant?: "grid" | "detail" | "form";
  cards?: number;
};

/** Stable route fallback that mirrors the app's common page shapes. */
export function PageSkeleton({ variant = "grid", cards = 8 }: PageSkeletonProps) {
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-10" role="status" aria-label="Loading page">
      <div className="route-skeleton animate-pulse motion-reduce:animate-none">
        <div className="h-3 w-24 rounded-full bg-neon/15" />
        <div className="mt-4 h-8 w-52 max-w-[70%] rounded-lg bg-panelMuted" />
        <div className="mt-3 h-4 w-80 max-w-full rounded bg-panelMuted" />

        {variant === "detail" ? (
          <div className="mt-8 grid gap-8 lg:grid-cols-2">
            <div className="aspect-square rounded-2xl border border-edge bg-panel" />
            <div className="space-y-4 rounded-2xl border border-edge bg-panel p-6">
              <div className="h-6 w-2/3 rounded bg-panelMuted" />
              <div className="h-4 w-full rounded bg-panelMuted" />
              <div className="h-4 w-5/6 rounded bg-panelMuted" />
              <div className="mt-8 h-12 w-full rounded-xl bg-panelMuted" />
            </div>
          </div>
        ) : variant === "form" ? (
          <div className="mt-8 max-w-3xl space-y-5 rounded-2xl border border-edge bg-panel p-6">
            {Array.from({ length: 4 }, (_, index) => (
              <div key={index} className="space-y-2">
                <div className="h-3 w-28 rounded bg-panelMuted" />
                <div className="h-12 w-full rounded-xl bg-panelMuted" />
              </div>
            ))}
          </div>
        ) : (
          <div className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {Array.from({ length: cards }, (_, index) => (
              <div key={index} className="overflow-hidden rounded-xl border border-edge bg-panel">
                <div className="aspect-square bg-panelMuted" />
                <div className="space-y-2 p-3">
                  <div className="h-4 w-2/3 rounded bg-panelMuted" />
                  <div className="h-3 w-1/2 rounded bg-panelMuted" />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
      <span className="sr-only">Loading…</span>
    </div>
  );
}

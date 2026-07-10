export default function CreditsLoading() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-10" role="status" aria-label="Loading Drip Station">
      <div className="border-b border-edge pb-5">
        <div className="h-8 w-40 animate-pulse rounded-lg bg-panelMuted motion-reduce:animate-none" />
        <div className="mt-3 h-4 w-80 max-w-full animate-pulse rounded bg-panelMuted motion-reduce:animate-none" />
      </div>
      <div className="mx-auto mt-8 max-w-md animate-pulse rounded-2xl border border-edge bg-panel p-8 motion-reduce:animate-none">
        <div className="mx-auto h-[110px] w-[110px] rounded-full bg-panelMuted" />
        <div className="mx-auto mt-6 h-3 w-28 rounded bg-panelMuted" />
        <div className="mx-auto mt-3 h-9 w-36 rounded bg-panelMuted" />
        <div className="mt-6 h-24 rounded-xl bg-ink/60" />
        <div className="mt-5 h-12 rounded-xl bg-panelMuted" />
      </div>
      <span className="sr-only">Loading wallet…</span>
    </div>
  );
}

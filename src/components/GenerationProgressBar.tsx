/** Thin progress bar for batch generation (0–100). */
export function GenerationProgressBar({ progress }: { progress: number | null }) {
  if (progress == null || progress <= 0) return null;

  return (
    <div
      className="mt-2 h-1 w-full overflow-hidden rounded-full bg-panelMuted"
      role="progressbar"
      aria-valuenow={progress}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div
        className="h-full bg-neon transition-[width] duration-500 ease-out"
        style={{ width: `${progress}%` }}
      />
    </div>
  );
}

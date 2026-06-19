/** Shared async generation / preload spinner overlay. */
export function GenerationProgress({
  sublabel,
  size = "md",
}: {
  sublabel?: string;
  size?: "sm" | "md" | "lg";
}) {
  const spinner =
    size === "lg"
      ? "h-20 w-20 border-2"
      : size === "sm"
        ? "h-8 w-8 border-2"
        : "h-10 w-10 border-2";

  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/40 backdrop-blur-sm">
      <div
        className={`${spinner} animate-spin rounded-full border-neon border-t-transparent shadow-glow`}
      />
      {sublabel && (
        <span className="mt-3 text-[10px] font-bold uppercase tracking-[0.25em] text-gray-400">
          {sublabel}
        </span>
      )}
    </div>
  );
}

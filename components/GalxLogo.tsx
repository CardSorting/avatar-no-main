interface GalxLogoProps {
  className?: string;
  markClassName?: string;
  showTagline?: boolean;
}

export function GalxMark({ className = '' }: { className?: string }) {
  return (
    <span
      className={`relative inline-flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[#00e59b]/35 bg-slate-950 shadow shadow-emerald-950/30 ${className}`}
      aria-hidden="true"
    >
      <span className="absolute inset-1 rounded-full border border-[#00e59b]/25 rotate-[-28deg]" />
      <span className="absolute h-1.5 w-1.5 rounded-full bg-[#00e59b] right-1.5 top-2 shadow-[0_0_12px_rgba(0,229,155,0.8)]" />
      <span className="relative font-black tracking-[-0.12em] text-white text-[12px] leading-none">
        G<span className="text-[#00e59b]">x</span>
      </span>
    </span>
  );
}

export function GalxLogo({
  className = '',
  markClassName = '',
  showTagline = false,
}: GalxLogoProps) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <GalxMark className={markClassName} />
      <span className="flex flex-col leading-none">
        <span className="text-xl font-black tracking-tight text-white">Galx</span>
        {showTagline && (
          <span className="mt-1 text-[9px] font-bold uppercase tracking-[0.18em] text-[#00e59b]">
            Persona Forge
          </span>
        )}
      </span>
    </span>
  );
}

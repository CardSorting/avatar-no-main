"use client";

import { useLinkStatus } from "next/link";

/** Immediate, layout-stable feedback while a linked route is being prepared. */
export function LinkPendingIndicator({ className = "" }: { className?: string }) {
  const { pending } = useLinkStatus();
  return (
    <span
      className={`inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-current transition-opacity ${pending ? "animate-pulse opacity-80 motion-reduce:animate-none" : "opacity-0"} ${className}`}
      role={pending ? "status" : undefined}
      aria-label={pending ? "Loading page" : undefined}
      aria-hidden={pending ? undefined : true}
    />
  );
}

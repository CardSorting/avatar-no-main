const CREDIT_BALANCE_EVENT = "galx:credit-balance";

/** Updates persistent wallet UI without forcing a full Server Component refresh. */
export function broadcastCreditBalance(credits: number): void {
  if (typeof window === "undefined" || !Number.isFinite(credits)) return;
  window.dispatchEvent(new CustomEvent<number>(CREDIT_BALANCE_EVENT, { detail: credits }));
}

export function subscribeCreditBalance(listener: (credits: number) => void): () => void {
  if (typeof window === "undefined") return () => undefined;
  const handle = (event: Event) => listener((event as CustomEvent<number>).detail);
  window.addEventListener(CREDIT_BALANCE_EVENT, handle);
  return () => window.removeEventListener(CREDIT_BALANCE_EVENT, handle);
}

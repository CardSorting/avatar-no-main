const CREDIT_BALANCE_EVENT = "galx:credit-balance";
const CREDIT_BALANCE_CHANNEL = "galx:wallet";

type CreditBalanceMessage = { type: "balance"; credits: number; scope: string | null; sentAt: number };

let channel: BroadcastChannel | null = null;
let walletScope: string | null = null;

function validCredits(credits: unknown): credits is number {
  return typeof credits === "number" && Number.isSafeInteger(credits) && credits >= 0;
}

function getChannel(): BroadcastChannel | null {
  if (typeof window === "undefined" || !("BroadcastChannel" in window)) return null;
  channel ??= new BroadcastChannel(CREDIT_BALANCE_CHANNEL);
  return channel;
}

/** Updates persistent wallet UI without forcing a full Server Component refresh. */
export function broadcastCreditBalance(credits: number, opts: { local?: boolean } = {}): void {
  if (typeof window === "undefined" || !validCredits(credits)) return;
  if (opts.local !== false) {
    window.dispatchEvent(new CustomEvent<number>(CREDIT_BALANCE_EVENT, { detail: credits }));
  }
  getChannel()?.postMessage({ type: "balance", credits, scope: walletScope, sentAt: Date.now() } satisfies CreditBalanceMessage);
}

export function setWalletEventScope(scope: string | null): void {
  walletScope = scope;
}

export function subscribeCreditBalance(listener: (credits: number, scope: string | null) => void): () => void {
  if (typeof window === "undefined") return () => undefined;
  const handleWindow = (event: Event) => {
    const credits = (event as CustomEvent<unknown>).detail;
    if (validCredits(credits)) listener(credits, walletScope);
  };
  const handleChannel = (event: MessageEvent<unknown>) => {
    const message = event.data as Partial<CreditBalanceMessage> | null;
    if (message?.type === "balance" && validCredits(message.credits)) listener(message.credits, message.scope ?? null);
  };
  const activeChannel = getChannel();
  window.addEventListener(CREDIT_BALANCE_EVENT, handleWindow);
  activeChannel?.addEventListener("message", handleChannel);
  return () => {
    window.removeEventListener(CREDIT_BALANCE_EVENT, handleWindow);
    activeChannel?.removeEventListener("message", handleChannel);
  };
}

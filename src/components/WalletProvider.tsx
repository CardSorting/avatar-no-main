"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { UserCredits } from "@/lib/credits";
import { broadcastCreditBalance, setWalletEventScope, subscribeCreditBalance } from "@/lib/client/wallet-events";

type WalletStatus = "idle" | "syncing" | "ready" | "error";

interface WalletContextValue {
  scope: string | null;
  balance: number | null;
  snapshot: UserCredits | null;
  status: WalletStatus;
  scopeWallet: (scope: string) => void;
  seedBalance: (credits: number) => void;
  seedSnapshot: (snapshot: UserCredits) => void;
  commitSnapshot: (snapshot: UserCredits) => void;
  refresh: () => Promise<UserCredits | null>;
}

const WalletContext = createContext<WalletContextValue | null>(null);

function snapshotVersion(snapshot: UserCredits): number {
  const update = snapshot.updateTime ? new Date(snapshot.updateTime).getTime() : 0;
  return Number.isFinite(update) ? update : 0;
}

export function WalletProvider({ children }: { children: React.ReactNode }) {
  const [scope, setScope] = useState<string | null>(null);
  const [balance, setBalance] = useState<number | null>(null);
  const [snapshot, setSnapshot] = useState<UserCredits | null>(null);
  const [status, setStatus] = useState<WalletStatus>("idle");
  const enabledRef = useRef(false);
  const scopeRef = useRef<string | null>(null);
  const snapshotRef = useRef<UserCredits | null>(null);
  const mutationVersionRef = useRef(0);
  const requestGenerationRef = useRef(0);
  const requestRef = useRef<Promise<UserCredits | null> | null>(null);

  const scopeWallet = useCallback((scope: string) => {
    if (!scope || scopeRef.current === scope) return;
    scopeRef.current = scope;
    setScope(scope);
    setWalletEventScope(scope);
    enabledRef.current = false;
    mutationVersionRef.current += 1;
    requestGenerationRef.current += 1;
    snapshotRef.current = null;
    requestRef.current = null;
    setSnapshot(null);
    setBalance(null);
    setStatus("idle");
  }, []);

  const acceptSnapshot = useCallback((incoming: UserCredits, force = false) => {
    if (!Number.isSafeInteger(incoming.creditsRemaining) || incoming.creditsRemaining < 0) return;
    const current = snapshotRef.current;
    if (!force && current && snapshotVersion(current) > snapshotVersion(incoming)) return;
    enabledRef.current = true;
    snapshotRef.current = incoming;
    setSnapshot(incoming);
    setBalance(incoming.creditsRemaining);
    setStatus("ready");
  }, []);

  const seedBalance = useCallback((credits: number) => {
    if (!Number.isSafeInteger(credits) || credits < 0) return;
    enabledRef.current = true;
    setBalance((current) => current ?? credits);
    setStatus((current) => current === "idle" ? "ready" : current);
  }, []);

  const seedSnapshot = useCallback((incoming: UserCredits) => {
    acceptSnapshot(incoming);
  }, [acceptSnapshot]);

  const commitSnapshot = useCallback((incoming: UserCredits) => {
    mutationVersionRef.current += 1;
    acceptSnapshot(incoming, true);
    broadcastCreditBalance(incoming.creditsRemaining, { local: false });
  }, [acceptSnapshot]);

  const refresh = useCallback(async (): Promise<UserCredits | null> => {
    if (!enabledRef.current) return null;
    if (requestRef.current) return requestRef.current;

    const mutationAtStart = mutationVersionRef.current;
    const scopeAtStart = scopeRef.current;
    const requestGeneration = ++requestGenerationRef.current;
    setStatus((current) => current === "idle" ? "syncing" : current);
    const request = (async () => {
      try {
        const response = await fetch("/api/credits/balance", {
          cache: "no-store",
          headers: { accept: "application/json" },
        });
        if (!response.ok) throw new Error(`wallet_sync_${response.status}`);
        const incoming = await response.json() as UserCredits;
        if (mutationVersionRef.current === mutationAtStart && scopeRef.current === scopeAtStart) {
          acceptSnapshot(incoming, true);
        }
        return incoming;
      } catch {
        if (scopeRef.current === scopeAtStart && requestGenerationRef.current === requestGeneration) {
          setStatus("error");
        }
        return null;
      } finally {
        if (requestGenerationRef.current === requestGeneration) requestRef.current = null;
      }
    })();
    requestRef.current = request;
    return request;
  }, [acceptSnapshot]);

  useEffect(() => subscribeCreditBalance((credits, scope) => {
    if (scopeRef.current && scope !== scopeRef.current) return;
    enabledRef.current = true;
    mutationVersionRef.current += 1;
    setBalance(credits);
    const current = snapshotRef.current;
    if (current) {
      const clientNow = Date.now();
      const merged: UserCredits = {
        ...current,
        creditsRemaining: credits,
        serverTime: clientNow,
        isDripAvailable:
          credits < current.dripCap &&
          (current.nextDripTime === 0 || clientNow >= current.nextDripTime),
      };
      snapshotRef.current = merged;
      setSnapshot(merged);
    }
    setStatus("ready");
    // Cross-tab messages carry the fast balance update; reconcile the full
    // cooldown/history snapshot immediately afterward.
    void refresh();
  }), [refresh]);

  useEffect(() => {
    const reconcileVisibleWallet = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    window.addEventListener("focus", reconcileVisibleWallet);
    document.addEventListener("visibilitychange", reconcileVisibleWallet);
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, 30_000);
    return () => {
      window.removeEventListener("focus", reconcileVisibleWallet);
      document.removeEventListener("visibilitychange", reconcileVisibleWallet);
      window.clearInterval(interval);
    };
  }, [refresh]);

  const value = useMemo<WalletContextValue>(() => ({
    scope,
    balance,
    snapshot,
    status,
    scopeWallet,
    seedBalance,
    seedSnapshot,
    commitSnapshot,
    refresh,
  }), [scope, balance, snapshot, status, scopeWallet, seedBalance, seedSnapshot, commitSnapshot, refresh]);

  return <WalletContext.Provider value={value}>{children}</WalletContext.Provider>;
}

export function useWallet(): WalletContextValue {
  const value = useContext(WalletContext);
  if (!value) throw new Error("useWallet must be used inside WalletProvider");
  return value;
}

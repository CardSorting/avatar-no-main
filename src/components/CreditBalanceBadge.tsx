"use client";

import { useEffect } from "react";
import Link from "@/components/Link";
import { useWallet } from "./WalletProvider";
import { LinkPendingIndicator } from "./LinkPendingIndicator";

interface CreditBalanceBadgeProps {
  credits: number;
  walletKey: string;
  size?: "sm" | "md" | "lg";
  interactive?: boolean;
}

export function CreditBalanceBadge({
  credits,
  walletKey,
  size = "md",
  interactive = true,
}: CreditBalanceBadgeProps) {
  const { scope, balance, scopeWallet, seedBalance, refresh } = useWallet();
  const displayCredits = scope === walletKey && balance != null ? balance : credits;

  useEffect(() => {
    scopeWallet(walletKey);
    seedBalance(credits);
    void refresh();
  }, [credits, scopeWallet, seedBalance, refresh, walletKey]);

  const sizeClasses = {
    sm: "px-2.5 py-0.5 text-xs gap-1",
    md: "px-3.5 py-1 text-sm gap-1.5",
    lg: "px-4.5 py-1.5 text-lg gap-2",
  };
  
  const iconSizes = {
    sm: "w-3 h-3",
    md: "w-3.5 h-3.5",
    lg: "w-4.5 h-4.5",
  };

  const badgeContent = (
    <span
      className={`inline-flex items-center rounded-full border border-edge bg-panel/60 font-semibold text-white tracking-wide select-none transition ${
        sizeClasses[size]
      } ${interactive ? "hover:border-neonSoft hover:bg-panel/85 cursor-pointer group" : ""}`}
    >
      <span className="text-gold flex items-center justify-center">
        <svg
          className={`${iconSizes[size]} filter drop-shadow-[0_0_3px_rgba(255,209,102,0.45)]`}
          viewBox="0 0 24 24"
          fill="currentColor"
          aria-hidden="true"
        >
          <path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z" />
        </svg>
      </span>
      <span className={interactive ? "group-hover:text-neonSoft transition-colors" : ""}>
        {displayCredits.toLocaleString()}
      </span>
      {interactive && (
        <span aria-hidden="true" className="ml-0.5 flex h-4.5 w-4.5 items-center justify-center rounded-full bg-neon/20 border border-neonSoft/30 text-neonSoft font-bold text-[10px] shadow-[0_0_6px_rgba(124,92,255,0.2)] group-hover:bg-neon group-hover:text-white group-hover:border-neon transition duration-300">
          +
        </span>
      )}
    </span>
  );

  if (interactive) {
    return (
      <Link
        href="/forge/credits"
        className="inline-flex min-h-9 items-center"
        aria-label={`${displayCredits.toLocaleString()} credits. Open Drip Station.`}
      >
        {badgeContent}
        <LinkPendingIndicator className="ml-1 text-neonSoft" />
      </Link>
    );
  }

  return badgeContent;
}

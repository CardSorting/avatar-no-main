"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import Link from "@/components/Link";
import type { SessionUser } from "@/lib/types";
import { signOut } from "@/lib/auth/client";
import { LinkPendingIndicator } from "./LinkPendingIndicator";

/** Sign-in / sign-out controls driven by the email-based auth system. */
export function AuthButtons({ user }: { user: SessionUser | null }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function handleSignOut() {
    setBusy(true);
    try {
      await signOut();
      router.replace("/");
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  if (user) {
    return (
      <div className="flex items-center gap-3 text-sm">
        <Link href="/account" className="hidden max-w-40 items-center gap-1.5 truncate text-gray-300 transition hover:text-white sm:inline-flex">
          <span className="truncate">{user.name ?? user.email ?? user.uid}</span>
          <LinkPendingIndicator />
        </Link>
        <button
          onClick={handleSignOut}
          disabled={busy}
          className="rounded-md border border-edge px-3 py-1.5 text-gray-300 transition hover:border-neon hover:text-white disabled:opacity-50"
        >
          {busy ? "…" : "Sign out"}
        </button>
      </div>
    );
  }

  return (
    <Link
      href="/login"
      className="inline-flex items-center gap-1.5 rounded-md bg-neon px-3 py-1.5 text-sm font-medium text-white shadow-glow transition hover:bg-neonSoft"
    >
      Sign in
      <LinkPendingIndicator />
    </Link>
  );
}

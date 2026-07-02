"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import Link from "@/components/Link";
import type { SessionUser } from "@/lib/types";
import { signOut } from "@/lib/auth/client";

/** Sign-in / sign-out controls driven by the email-based auth system. */
export function AuthButtons({ user }: { user: SessionUser | null }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function handleSignOut() {
    setBusy(true);
    try {
      await signOut();
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  if (user) {
    return (
      <div className="flex items-center gap-3 text-sm">
        <span className="hidden text-gray-300 sm:inline">{user.name ?? user.email ?? user.uid}</span>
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
      className="rounded-md bg-neon px-3 py-1.5 text-sm font-medium text-white shadow-glow transition hover:bg-neonSoft"
    >
      Sign in
    </Link>
  );
}

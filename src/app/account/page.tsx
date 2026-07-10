import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AccountSettings } from "@/components/auth/AccountSettings";
import { currentUser } from "@/lib/auth/session";
import { getUserById } from "@/lib/db/user-store";
import { brandTitle } from "@/lib/branding";

export const metadata: Metadata = {
  title: brandTitle("Account"),
  description: "Manage your profile, password, and account.",
};

export default async function AccountPage() {
  const user = await currentUser();
  if (!user) redirect("/login?callbackUrl=/account");
  const account = await getUserById(user.uid);
  if (!account) redirect("/login?callbackUrl=/account");

  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 sm:py-16">
      <div className="mb-10">
        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-neon">Account</p>
        <h1 className="mt-3 text-3xl font-bold text-white">Settings</h1>
        <p className="mt-2 text-sm text-gray-400">Manage your identity and sign-in security.</p>
      </div>
      <AccountSettings
        initialName={account.name ?? ""}
        initialEmail={account.email}
        memberSince={account.createdAt}
      />
    </div>
  );
}

"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { signOut } from "@/lib/auth/client";

type Notice = { kind: "success" | "error"; message: string } | null;

async function apiError(response: Response): Promise<string> {
  const data = await response.json().catch(() => null) as { error?: string } | null;
  return data?.error ?? "The request could not be completed";
}

export function AccountSettings({
  initialName,
  initialEmail,
  memberSince,
}: {
  initialName: string;
  initialEmail: string;
  memberSince: string;
}) {
  const router = useRouter();
  const [name, setName] = useState(initialName);
  const [email, setEmail] = useState(initialEmail);
  const [profilePassword, setProfilePassword] = useState("");
  const [profileNotice, setProfileNotice] = useState<Notice>(null);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordNotice, setPasswordNotice] = useState<Notice>(null);
  const [deletePassword, setDeletePassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [deleteNotice, setDeleteNotice] = useState<Notice>(null);
  const [busy, setBusy] = useState<"profile" | "password" | "delete" | null>(null);
  const emailChanged = email.trim().toLowerCase() !== initialEmail;

  async function saveProfile(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy("profile");
    setProfileNotice(null);
    try {
      const response = await fetch("/api/account/profile", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name, email, currentPassword: profilePassword }),
      });
      if (!response.ok) throw new Error(await apiError(response));
      setProfilePassword("");
      setProfileNotice({ kind: "success", message: "Profile updated" });
      router.refresh();
    } catch (error) {
      setProfileNotice({ kind: "error", message: error instanceof Error ? error.message : "Profile update failed" });
    } finally {
      setBusy(null);
    }
  }

  async function savePassword(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPasswordNotice(null);
    if (newPassword !== confirmPassword) {
      setPasswordNotice({ kind: "error", message: "New passwords do not match" });
      return;
    }
    setBusy("password");
    try {
      const response = await fetch("/api/account/password", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      if (!response.ok) throw new Error(await apiError(response));
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      await signOut();
      router.replace("/login");
      router.refresh();
    } catch (error) {
      setPasswordNotice({ kind: "error", message: error instanceof Error ? error.message : "Password change failed" });
    } finally {
      setBusy(null);
    }
  }

  async function removeAccount(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy("delete");
    setDeleteNotice(null);
    try {
      const response = await fetch("/api/account", {
        method: "DELETE",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ password: deletePassword, confirmation }),
      });
      if (!response.ok) throw new Error(await apiError(response));
      await signOut();
      router.replace("/");
      router.refresh();
    } catch (error) {
      setDeleteNotice({ kind: "error", message: error instanceof Error ? error.message : "Account deletion failed" });
      setBusy(null);
    }
  }

  return (
    <div className="space-y-6">
      <SettingsCard title="Profile" description={`Member since ${new Intl.DateTimeFormat("en-US", { dateStyle: "long" }).format(new Date(memberSince))}`}>
        <form onSubmit={saveProfile} className="space-y-5">
          <FormField label="Display name" htmlFor="account-name">
            <input id="account-name" className="auth-input" autoComplete="name" maxLength={80} value={name} onChange={(event) => setName(event.target.value)} />
          </FormField>
          <FormField label="Email" htmlFor="account-email">
            <input id="account-email" className="auth-input" type="email" autoComplete="email" required maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} />
          </FormField>
          {emailChanged && (
            <FormField label="Current password" htmlFor="profile-password" hint="Required to change email">
              <input id="profile-password" className="auth-input" type="password" autoComplete="current-password" required value={profilePassword} onChange={(event) => setProfilePassword(event.target.value)} />
            </FormField>
          )}
          <FormActions notice={profileNotice}>
            <SubmitButton busy={busy === "profile"}>Save profile</SubmitButton>
          </FormActions>
        </form>
      </SettingsCard>

      <SettingsCard title="Password" description="Use at least 8 characters and avoid reusing a password from another service.">
        <form onSubmit={savePassword} className="space-y-5">
          <FormField label="Current password" htmlFor="current-password">
            <input id="current-password" className="auth-input" type="password" autoComplete="current-password" required value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} />
          </FormField>
          <div className="grid gap-5 sm:grid-cols-2">
            <FormField label="New password" htmlFor="new-password">
              <input id="new-password" className="auth-input" type="password" autoComplete="new-password" required minLength={8} maxLength={128} value={newPassword} onChange={(event) => setNewPassword(event.target.value)} />
            </FormField>
            <FormField label="Confirm new password" htmlFor="confirm-new-password">
              <input id="confirm-new-password" className="auth-input" type="password" autoComplete="new-password" required minLength={8} maxLength={128} value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} />
            </FormField>
          </div>
          <FormActions notice={passwordNotice}>
            <SubmitButton busy={busy === "password"}>Change password</SubmitButton>
          </FormActions>
        </form>
      </SettingsCard>

      <section className="rounded-2xl border border-ur/25 bg-ur/[0.04] p-6 sm:p-8">
        <h2 className="text-lg font-semibold text-white">Delete account</h2>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-gray-400">
          This removes your login and profile permanently. Your public marketplace history may be retained for transaction integrity.
        </p>
        <form onSubmit={removeAccount} className="mt-6 grid gap-5 sm:grid-cols-2">
          <FormField label="Password" htmlFor="delete-password">
            <input id="delete-password" className="auth-input" type="password" autoComplete="current-password" required value={deletePassword} onChange={(event) => setDeletePassword(event.target.value)} />
          </FormField>
          <FormField label="Type DELETE" htmlFor="delete-confirmation">
            <input id="delete-confirmation" className="auth-input" required value={confirmation} onChange={(event) => setConfirmation(event.target.value)} />
          </FormField>
          <div className="sm:col-span-2">
            {deleteNotice && <NoticeView notice={deleteNotice} />}
            <button type="submit" disabled={busy === "delete" || confirmation !== "DELETE"} className="mt-4 rounded-xl border border-ur/40 bg-ur/10 px-4 py-2.5 text-sm font-semibold text-ur transition hover:bg-ur/20 disabled:cursor-not-allowed disabled:opacity-40">
              {busy === "delete" ? "Deleting…" : "Delete my account"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}

function SettingsCard({ title, description, children }: { title: string; description: string; children: React.ReactNode }) {
  return <section className="rounded-2xl border border-white/10 bg-panel/60 p-6 sm:p-8"><h2 className="text-lg font-semibold text-white">{title}</h2><p className="mt-2 mb-7 text-sm text-gray-400">{description}</p>{children}</section>;
}

function FormField({ label, htmlFor, hint, children }: { label: string; htmlFor: string; hint?: string; children: React.ReactNode }) {
  return <div><div className="mb-1.5 flex justify-between gap-4"><label htmlFor={htmlFor} className="text-xs font-medium text-gray-300">{label}</label>{hint && <span className="text-[11px] text-gray-500">{hint}</span>}</div>{children}</div>;
}

function FormActions({ notice, children }: { notice: Notice; children: React.ReactNode }) {
  return <div className="flex flex-col-reverse items-start justify-between gap-3 border-t border-white/10 pt-5 sm:flex-row sm:items-center">{children}{notice ? <NoticeView notice={notice} /> : <span />}</div>;
}

function NoticeView({ notice }: { notice: NonNullable<Notice> }) {
  return <p role={notice.kind === "error" ? "alert" : "status"} className={`text-sm ${notice.kind === "success" ? "text-emerald-400" : "text-ur"}`}>{notice.message}</p>;
}

function SubmitButton({ busy, children }: { busy: boolean; children: React.ReactNode }) {
  return <button type="submit" disabled={busy} className="rounded-xl bg-neon px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-neonSoft disabled:opacity-50">{busy ? "Saving…" : children}</button>;
}

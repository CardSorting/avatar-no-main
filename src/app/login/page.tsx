import { redirect } from "next/navigation";
import { AuthPanel } from "@/components/auth/AuthPanel";
import { currentUser } from "@/lib/auth/session";
import { safeCallbackUrl } from "@/lib/auth/validation";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ callbackUrl?: string; mode?: string }>;
}) {
  const params = await searchParams;
  const callbackUrl = safeCallbackUrl(params.callbackUrl);
  const user = await currentUser();
  if (user) redirect(callbackUrl);

  return <AuthPanel callbackUrl={callbackUrl} initialMode={params.mode === "signup" ? "signup" : "signin"} />;
}

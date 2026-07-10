import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/api/auth";
import { rejectCrossSiteMutation } from "@/lib/auth/request";
import { normalizeEmail, normalizeName, validateEmail, validateName } from "@/lib/auth/validation";
import { updateUserProfile, verifyUserPassword } from "@/lib/db/user-store";

export const dynamic = "force-dynamic";

export async function PATCH(request: Request) {
  const crossSite = rejectCrossSiteMutation(request);
  if (crossSite) return crossSite;
  const auth = await requireApiUser(request);
  if (!auth.ok) return auth.response;

  let body: { email?: string; name?: string; currentPassword?: string };
  try {
    body = await request.json() as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const email = normalizeEmail(body.email);
  const name = normalizeName(body.name);
  const validationError = validateEmail(email) ?? validateName(name);
  if (validationError) return NextResponse.json({ error: validationError }, { status: 400 });

  if (email !== auth.user.email) {
    if (!body.currentPassword || !await verifyUserPassword(auth.user.uid, body.currentPassword)) {
      return NextResponse.json({ error: "Current password is required to change your email" }, { status: 403 });
    }
  }

  try {
    const user = await updateUserProfile(auth.user.uid, { email, name });
    return NextResponse.json({ user: { id: user.id, email: user.email, name: user.name } });
  } catch (error) {
    if (error instanceof Error && error.message === "ACCOUNT_EXISTS") {
      return NextResponse.json({ error: "An account with this email already exists" }, { status: 409 });
    }
    console.error("[auth] profile update failed:", error);
    return NextResponse.json({ error: "Profile update failed" }, { status: 500 });
  }
}

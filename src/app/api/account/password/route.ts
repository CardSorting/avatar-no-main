import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/api/auth";
import { rejectCrossSiteMutation } from "@/lib/auth/request";
import { validatePassword } from "@/lib/auth/validation";
import { changeUserPassword, verifyUserPassword } from "@/lib/db/user-store";

export const dynamic = "force-dynamic";

export async function PUT(request: Request) {
  const crossSite = rejectCrossSiteMutation(request);
  if (crossSite) return crossSite;
  const auth = await requireApiUser(request);
  if (!auth.ok) return auth.response;

  let body: { currentPassword?: string; newPassword?: string };
  try {
    body = await request.json() as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }
  const validationError = validatePassword(body.newPassword);
  if (validationError) return NextResponse.json({ error: validationError }, { status: 400 });
  if (!body.currentPassword || !await verifyUserPassword(auth.user.uid, body.currentPassword)) {
    return NextResponse.json({ error: "Current password is incorrect" }, { status: 403 });
  }
  if (body.currentPassword === body.newPassword) {
    return NextResponse.json({ error: "Choose a password you have not just used" }, { status: 400 });
  }

  await changeUserPassword(auth.user.uid, body.newPassword!);
  return NextResponse.json({ ok: true });
}

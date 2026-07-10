import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/api/auth";
import { rejectCrossSiteMutation } from "@/lib/auth/request";
import { deleteUser, verifyUserPassword } from "@/lib/db/user-store";

export const dynamic = "force-dynamic";

export async function DELETE(request: Request) {
  const crossSite = rejectCrossSiteMutation(request);
  if (crossSite) return crossSite;
  const auth = await requireApiUser(request);
  if (!auth.ok) return auth.response;

  let body: { password?: string; confirmation?: string };
  try {
    body = await request.json() as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }
  if (body.confirmation !== "DELETE") {
    return NextResponse.json({ error: "Type DELETE to confirm" }, { status: 400 });
  }
  if (!body.password || !await verifyUserPassword(auth.user.uid, body.password)) {
    return NextResponse.json({ error: "Password is incorrect" }, { status: 403 });
  }

  await deleteUser(auth.user.uid);
  return NextResponse.json({ ok: true });
}

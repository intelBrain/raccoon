import { NextRequest, NextResponse } from "next/server";
import { changeCurrentPassword, currentUser, isPlatformAdmin } from "@/lib/auth";
import { hasSameOrigin } from "@/lib/request-origin";

export async function POST(request: NextRequest) {
  if (!hasSameOrigin(request)) return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403 });
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });
  if (!isPlatformAdmin(user)) return NextResponse.json({ error: "Only the platform administrator can change administrator login credentials." }, { status: 403 });
  let body: { currentPassword?: unknown; newPassword?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }
  if (
    typeof body.currentPassword !== "string" ||
    typeof body.newPassword !== "string" ||
    !body.currentPassword ||
    body.newPassword.length < 12 ||
    body.newPassword.length > 1024
  ) {
    return NextResponse.json({ error: "Enter your current password and a new password of at least 12 characters." }, { status: 400 });
  }
  try {
    await changeCurrentPassword(body.currentPassword, body.newPassword);
    return NextResponse.json({ updated: true }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof Error && error.message === "Current password is incorrect.") {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    console.error("Could not change the administrator password:", error);
    return NextResponse.json({ error: "Could not change the password. Please retry." }, { status: 503 });
  }
}

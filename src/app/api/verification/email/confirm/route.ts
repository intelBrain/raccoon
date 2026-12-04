import { NextRequest, NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { confirmEmailVerificationCode } from "@/lib/mailbox";
import { hasSameOrigin } from "@/lib/request-origin";

export async function POST(request: NextRequest) {
  if (!hasSameOrigin(request)) return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403 });
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });
  let email = "";
  let code = "";
  try {
    const body = await request.json() as { email?: unknown; code?: unknown };
    email = typeof body.email === "string" ? body.email : "";
    code = typeof body.code === "string" ? body.code : "";
  } catch {
    return NextResponse.json({ error: "Enter the email and code." }, { status: 400 });
  }
  try {
    const address = await confirmEmailVerificationCode(user.id, email, code);
    return NextResponse.json({ address }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not confirm the code.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

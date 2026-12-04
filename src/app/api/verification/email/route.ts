import { NextRequest, NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { sendEmailVerificationCode } from "@/lib/mailbox";
import { hasSameOrigin } from "@/lib/request-origin";

export async function POST(request: NextRequest) {
  if (!hasSameOrigin(request)) return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403 });
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });
  let email = "";
  try {
    const body = await request.json() as { email?: unknown };
    email = typeof body.email === "string" ? body.email : "";
  } catch {
    return NextResponse.json({ error: "Enter an email address." }, { status: 400 });
  }
  try {
    const result = await sendEmailVerificationCode(user.id, email);
    return NextResponse.json({ delivered: result.delivered }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not send the verification code.";
    const status = message.includes("not configured") || message.includes("Email delivery") ? 503 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}

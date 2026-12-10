import { NextRequest, NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { completeSubscriptionReturn, readSubscriptionAccess } from "@/lib/subscription-store";

export async function GET(request: NextRequest) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ role: null, access: null });
  const reference = request.nextUrl.searchParams.get("reference") || request.nextUrl.searchParams.get("trxref") || "";
  if (user.role === "seeker" && reference) {
    await completeSubscriptionReturn(reference, user.id).catch(() => null);
  }
  if (user.role !== "seeker") return NextResponse.json({ role: user.role, access: null });
  const access = await readSubscriptionAccess(user.id);
  return NextResponse.json({
    role: user.role,
    access: access.allow && access.programEnabled
      ? { planLabel: access.planLabel, remaining: access.remaining }
      : null,
  });
}

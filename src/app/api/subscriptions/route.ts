import { NextRequest, NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { hasSameOrigin, redirectToPath } from "@/lib/request-origin";
import { isSubscriptionPlanId } from "@/lib/subscription-plans";
import { startTalentSubscription } from "@/lib/subscription-store";

export async function POST(request: NextRequest) {
  if (!hasSameOrigin(request)) {
    return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403 });
  }
  const user = await currentUser();
  if (!user || user.role !== "seeker") {
    return redirectToPath("/login?next=/pricing");
  }
  const form = await request.formData();
  const plan = String(form.get("plan") || "");
  if (!isSubscriptionPlanId(plan)) {
    return redirectToPath("/pricing?error=Choose+a+subscription+period.");
  }
  try {
    const checkout = await startTalentSubscription({
      userId: user.id,
      email: user.email,
      planId: plan,
      callbackUrl: `${request.nextUrl.origin}/pricing`,
    });
    if (!checkout.configured || !checkout.authorizationUrl) {
      return redirectToPath("/pricing?error=Subscription+checkout+is+not+configured.");
    }
    return NextResponse.redirect(checkout.authorizationUrl, 303);
  } catch (error) {
    const message = error instanceof Error ? error.message : "The subscription could not start.";
    return redirectToPath(`/pricing?error=${encodeURIComponent(message)}`);
  }
}

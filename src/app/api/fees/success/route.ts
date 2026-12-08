import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { hasSameOrigin, redirectToPath } from "@/lib/request-origin";
import { paystackCheckoutUrl } from "@/lib/payments/paystack";
import { beginSuccessFeeCheckout } from "@/lib/success-fee";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  if (!hasSameOrigin(request)) return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403 });
  try {
    const user = await requireUser();
    if (user.role !== "seeker") return redirectToPath("/seeker?fee=talent#seeker-fees");
    const form = await request.formData();
    const result = await beginSuccessFeeCheckout(user.id, user.email, String(form.get("feeId") || "").trim());
    if (result.authorizationUrl && paystackCheckoutUrl(result.authorizationUrl)) {
      return NextResponse.redirect(result.authorizationUrl, 303);
    }
    if (!result.configured) return redirectToPath("/seeker?fee=unconfigured#seeker-fees");
    return redirectToPath("/seeker?fee=paid#seeker-fees");
  } catch {
    return redirectToPath("/seeker?fee=error#seeker-fees");
  }
}

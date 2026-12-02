import { NextRequest, NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth";
import { createDirectConnect } from "@/lib/connections";
import { prisma } from "@/lib/db";
import type { PaymentMethod } from "@/lib/payments/orchestrator";
import { hasSameOrigin, redirectToPath } from "@/lib/request-origin";

export async function POST(request: NextRequest) {
  if (!hasSameOrigin(request)) return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403 });
  let user;
  try {
    user = await requirePermission("connections:create");
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not authorize this request.";
    return NextResponse.json({ error: message }, { status: message === "Unauthorized" ? 401 : 403 });
  }
  if (user.role !== "seeker") {
    return NextResponse.json({ error: "Only job seekers can create a Direct Connect." }, { status: 403 });
  }
  const form = await request.formData();
  const jobId = String(form.get("jobId") || "");
  const job = await prisma.job.findUnique({ where: { id: jobId }, select: { slug: true } });
  if (!job) return NextResponse.json({ error: "Job not found." }, { status: 404 });
  const requestedMethod = String(form.get("method") || "card");
  if (!["card", "wallet"].includes(requestedMethod)) {
    return NextResponse.json({ error: "Choose a supported payment method." }, { status: 400 });
  }
  const method: PaymentMethod | "wallet" = requestedMethod === "wallet" ? "wallet" : "card";
  try {
    const result = await createDirectConnect({ seekerId: user.id, jobId, method });
    if (result.checkout?.redirectUrl) {
      if (result.checkout.redirectUrl.startsWith("/")) {
        return redirectToPath(result.checkout.redirectUrl);
      }
      const checkoutUrl = new URL(result.checkout.redirectUrl);
      if (checkoutUrl.origin !== "https://checkout.stripe.com") {
        throw new Error("Stripe returned an unexpected checkout destination.");
      }
      return NextResponse.redirect(checkoutUrl, 303);
    }
    return redirectToPath(`/seeker?connected=${result.connectionId}`);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not create a Direct Connect.";
    return redirectToPath(`/jobs/${job.slug}?connectError=${encodeURIComponent(message)}`);
  }
}

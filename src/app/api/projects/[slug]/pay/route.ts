import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { projectErrorResponse } from "@/lib/project-http";
import { destinationFromRecord, isEscrowRail } from "@/lib/escrow-rails";
import { beginProjectPayment, paystackCheckoutDestination, ProjectError, recordProjectEscrowSend } from "@/lib/projects";
import { hasSameOrigin, redirectToPath } from "@/lib/request-origin";

export const runtime = "nodejs";

export async function POST(request: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  if (!hasSameOrigin(request)) return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403 });
  const { slug } = await params;
  try {
    const user = await requireUser();
    const form = await request.formData();
    if (isEscrowRail(String(form.get("method") || ""))) {
      await recordProjectEscrowSend(user, slug, destinationFromRecord(form));
      return redirectToPath(`/projects/${slug}/workspace?payment=rail`);
    }
    const payment = await beginProjectPayment(user, slug);
    if (!payment.configured) throw new ProjectError("Payment is not configured.", 503);
    if (payment.authorizationUrl) return NextResponse.redirect(paystackCheckoutDestination(payment.authorizationUrl), 303);
    return redirectToPath(`/projects/${slug}/workspace`);
  } catch (error) {
    return projectErrorResponse(request, error, "Direct Connect could not start the payment.", `/projects/${slug}/workspace`);
  }
}

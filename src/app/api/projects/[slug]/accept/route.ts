import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { projectErrorResponse } from "@/lib/project-http";
import { acceptProjectApplicant, paystackCheckoutDestination } from "@/lib/projects";
import { hasSameOrigin, redirectToPath } from "@/lib/request-origin";

export const runtime = "nodejs";

export async function POST(request: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  if (!hasSameOrigin(request)) return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403 });
  const { slug } = await params;
  try {
    const user = await requireUser();
    const form = await request.formData();
    const seekerId = String(form.get("seekerId") || "");
    const result = await acceptProjectApplicant(user, slug, seekerId, String(form.get("payDeposit") || "") === "1");
    if (result.payment.authorizationUrl) {
      return NextResponse.redirect(paystackCheckoutDestination(result.payment.authorizationUrl), 303);
    }
    const query = new URLSearchParams();
    if (!result.payment.configured) query.set("payment", "unconfigured");
    if (result.payment.error) query.set("error", result.payment.error);
    const suffix = query.toString();
    return redirectToPath(`/projects/${result.slug}/workspace${suffix ? `?${suffix}` : ""}`);
  } catch (error) {
    return projectErrorResponse(request, error, "The applicant could not be accepted.", `/projects/${slug}`);
  }
}

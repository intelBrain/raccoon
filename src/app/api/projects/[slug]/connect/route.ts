import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { projectErrorResponse } from "@/lib/project-http";
import { destinationFromRecord, isEscrowRail } from "@/lib/escrow-rails";
import { beginProjectDirectConnect, paystackCheckoutDestination, recordProjectFeeRail } from "@/lib/projects";
import { hasSameOrigin, redirectToPath } from "@/lib/request-origin";

export const runtime = "nodejs";

export async function POST(request: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  if (!hasSameOrigin(request)) return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403 });
  const { slug } = await params;
  try {
    const user = await requireUser();
    const form = await request.formData();
    if (isEscrowRail(String(form.get("method") || ""))) {
      await recordProjectFeeRail(user, slug, destinationFromRecord(form));
      return redirectToPath(`/projects/${slug}?notice=${encodeURIComponent("Fee sent. A platform admin will confirm it.")}`);
    }
    const result = await beginProjectDirectConnect(user, slug);
    if (result.authorizationUrl) {
      return NextResponse.redirect(paystackCheckoutDestination(result.authorizationUrl), 303);
    }
    if (!result.configured) return redirectToPath(`/projects/${slug}?payment=unconfigured`);
    return redirectToPath(`/projects/${slug}?notice=Direct%20Connect%20is%20already%20paid%20for%20this%20project.`);
  } catch (error) {
    return projectErrorResponse(request, error, "Direct Connect could not be started.", `/projects/${slug}`);
  }
}

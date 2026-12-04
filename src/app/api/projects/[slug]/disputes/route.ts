import { NextRequest, NextResponse } from "next/server";
import { AdminControlError, openProjectDispute } from "@/lib/admin-actions";
import { requireUser } from "@/lib/auth";
import { projectErrorResponse } from "@/lib/project-http";
import { hasSameOrigin, redirectToPath } from "@/lib/request-origin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  if (!hasSameOrigin(request)) return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403 });
  const { slug } = await params;
  const back = `/projects/${slug}/workspace`;
  try {
    const user = await requireUser();
    const form = await request.formData();
    await openProjectDispute({ id: user.id, name: user.name }, slug, form.get("reason"));
    return redirectToPath(`${back}?notice=${encodeURIComponent("Dispute opened. An administrator can review it.")}`);
  } catch (error) {
    if (error instanceof AdminControlError) {
      return redirectToPath(`${back}?error=${encodeURIComponent(error.message.slice(0, 300))}`);
    }
    return projectErrorResponse(request, error, "The dispute could not be opened.", back);
  }
}

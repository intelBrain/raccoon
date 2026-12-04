import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { projectErrorResponse } from "@/lib/project-http";
import { acceptProjectInvite } from "@/lib/projects";
import { hasSameOrigin, redirectToPath } from "@/lib/request-origin";

export const runtime = "nodejs";

export async function POST(request: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  if (!hasSameOrigin(request)) return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403 });
  const { slug } = await params;
  try {
    const user = await requireUser();
    await acceptProjectInvite(user, slug);
    const type = request.headers.get("content-type") ?? "";
    if (type.includes("application/json")) {
      return NextResponse.json({ accepted: true }, { headers: { "Cache-Control": "no-store" } });
    }
    return redirectToPath(`/projects/${slug}?inviteAccepted=1`);
  } catch (error) {
    return projectErrorResponse(request, error, "The invitation could not be accepted.", `/projects/${slug}`);
  }
}

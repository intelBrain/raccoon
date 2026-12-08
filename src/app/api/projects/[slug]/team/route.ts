import { NextRequest } from "next/server";
import { requireUser } from "@/lib/auth";
import { projectErrorResponse } from "@/lib/project-http";
import { hasSameOrigin, redirectToPath } from "@/lib/request-origin";
import { inviteTeammate } from "@/lib/teams";

export const runtime = "nodejs";

export async function POST(request: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  if (!hasSameOrigin(request)) return redirectToPath("/projects");
  const { slug } = await params;
  try {
    const user = await requireUser();
    const form = await request.formData();
    await inviteTeammate(user, slug, form.get("email"));
    return redirectToPath(`/projects/${slug}/workspace?notice=Invitation%20sent.`);
  } catch (error) {
    return projectErrorResponse(request, error, "The teammate could not be invited.", `/projects/${slug}/workspace`);
  }
}

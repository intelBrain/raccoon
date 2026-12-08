import { NextRequest } from "next/server";
import { requireUser } from "@/lib/auth";
import { projectErrorResponse } from "@/lib/project-http";
import { hasSameOrigin, redirectToPath } from "@/lib/request-origin";
import { inviteTalentToJob } from "@/lib/teams";

export const runtime = "nodejs";

export async function POST(request: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  if (!hasSameOrigin(request)) return redirectToPath("/projects");
  const { slug } = await params;
  try {
    const user = await requireUser();
    const form = await request.formData();
    await inviteTalentToJob(user, slug, form.get("jobId"));
    return redirectToPath(`/projects/${slug}/workspace?notice=Invitation%20sent.`);
  } catch (error) {
    return projectErrorResponse(request, error, "The role invitation could not be sent.", `/projects/${slug}/workspace`);
  }
}

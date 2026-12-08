import { NextRequest } from "next/server";
import { requireUser } from "@/lib/auth";
import { projectErrorResponse } from "@/lib/project-http";
import { hasSameOrigin, redirectToPath } from "@/lib/request-origin";
import { acceptTeamInvite } from "@/lib/teams";

export const runtime = "nodejs";

export async function POST(request: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  if (!hasSameOrigin(request)) return redirectToPath("/projects");
  const { slug } = await params;
  try {
    const user = await requireUser();
    await acceptTeamInvite(user, slug);
    return redirectToPath(`/projects/${slug}/workspace?notice=You%20joined%20the%20team.`);
  } catch (error) {
    return projectErrorResponse(request, error, "The invitation could not be accepted.", `/projects/${slug}`);
  }
}

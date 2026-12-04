import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { projectErrorResponse } from "@/lib/project-http";
import { updateProjectMilestone } from "@/lib/projects";
import { hasSameOrigin, redirectToPath } from "@/lib/request-origin";

export const runtime = "nodejs";

export async function POST(request: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  if (!hasSameOrigin(request)) return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403 });
  const { slug } = await params;
  try {
    const user = await requireUser();
    const form = await request.formData();
    await updateProjectMilestone(user, slug, String(form.get("milestoneId") || ""), form.get("title"), form.get("status"));
    return redirectToPath(`/projects/${slug}/workspace?milestone=1`);
  } catch (error) {
    return projectErrorResponse(request, error, "The milestone could not be saved.", `/projects/${slug}/workspace`);
  }
}

import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { projectErrorResponse } from "@/lib/project-http";
import { submitProjectReview } from "@/lib/projects";
import { hasSameOrigin, redirectToPath } from "@/lib/request-origin";

export const runtime = "nodejs";

export async function POST(request: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  if (!hasSameOrigin(request)) return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403 });
  const { slug } = await params;
  try {
    const user = await requireUser();
    const form = await request.formData();
    await submitProjectReview(user, slug, {
      outcomeQuality: form.get("outcomeQuality"),
      communication: form.get("communication"),
      reliability: form.get("reliability"),
      comment: form.get("comment"),
    });
    return redirectToPath(`/projects/${slug}/workspace?reviewed=1`);
  } catch (error) {
    return projectErrorResponse(request, error, "The review could not be saved.", `/projects/${slug}/workspace`);
  }
}

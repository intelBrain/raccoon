import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { parseProjectMessage } from "@/lib/project-loop";
import { projectErrorResponse } from "@/lib/project-http";
import { addProjectMessage } from "@/lib/projects";
import { hasSameOrigin, redirectToPath } from "@/lib/request-origin";

export const runtime = "nodejs";

export async function POST(request: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  if (!hasSameOrigin(request)) return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403 });
  const { slug } = await params;
  try {
    const user = await requireUser();
    const form = await request.formData();
    await addProjectMessage(user, slug, parseProjectMessage(form.get("body")));
    return redirectToPath(`/projects/${slug}/workspace?sent=1`);
  } catch (error) {
    return projectErrorResponse(request, error, "The message could not be sent.", `/projects/${slug}/workspace`);
  }
}

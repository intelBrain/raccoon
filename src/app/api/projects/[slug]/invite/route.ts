import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { projectErrorResponse } from "@/lib/project-http";
import { inviteProjectTalent, ProjectError } from "@/lib/projects";
import { hasSameOrigin, redirectToPath } from "@/lib/request-origin";

export const runtime = "nodejs";

async function readSeekerId(request: NextRequest) {
  const type = request.headers.get("content-type") ?? "";
  if (type.includes("application/json")) {
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") throw new ProjectError("Choose talent to invite.", 400);
    return String((body as { seekerId?: unknown }).seekerId ?? "");
  }
  const form = await request.formData();
  return String(form.get("seekerId") ?? "");
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  if (!hasSameOrigin(request)) return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403 });
  const { slug } = await params;
  try {
    const user = await requireUser();
    await inviteProjectTalent(user, slug, await readSeekerId(request));
    const type = request.headers.get("content-type") ?? "";
    if (type.includes("application/json")) {
      return NextResponse.json({ invited: true }, { headers: { "Cache-Control": "no-store" } });
    }
    return redirectToPath(`/projects/${slug}?invited=1`);
  } catch (error) {
    return projectErrorResponse(request, error, "The invitation could not be sent.", `/projects/${slug}`);
  }
}

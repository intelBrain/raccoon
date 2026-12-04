import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { parseProjectInput } from "@/lib/project-loop";
import { projectErrorResponse } from "@/lib/project-http";
import { createProjectPost, inviteProjectTalent, ProjectError } from "@/lib/projects";
import { hasSameOrigin, redirectToPath } from "@/lib/request-origin";

export const runtime = "nodejs";

async function readInput(request: NextRequest) {
  const type = request.headers.get("content-type") ?? "";
  if (type.includes("application/json")) {
    const body = await request.json();
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      throw new ProjectError("Complete the project title, deliverables, skills, timeline, and budget.", 400);
    }
    return body as Record<string, unknown>;
  }
  const form = await request.formData();
  return {
    title: form.get("title"),
    deliverables: form.get("deliverables"),
    skills: form.get("skills"),
    timeline: form.get("timeline"),
    budget: form.get("budget"),
    currency: form.get("currency"),
    deadlineAt: form.get("deadlineAt"),
    seekerId: form.get("seekerId"),
    note: form.get("note"),
  };
}

export async function POST(request: NextRequest) {
  if (!hasSameOrigin(request)) return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403 });
  try {
    const user = await requireUser();
    if (user.role !== "employer") throw new ProjectError("Only employers can post a project.", 403);
    const raw = await readInput(request);
    const input = parseProjectInput(raw);
    const project = await createProjectPost(user, input);
    const seekerId = typeof raw.seekerId === "string" ? raw.seekerId.trim() : "";
    const note = typeof raw.note === "string" ? raw.note.trim() : "";
    const type = request.headers.get("content-type") ?? "";
    if (seekerId) {
      try {
        await inviteProjectTalent(user, project.slug, seekerId, note);
      } catch (error) {
        const message = error instanceof ProjectError ? error.message : "The project was posted, but the invitation was not sent.";
        if (type.includes("application/json")) {
          return NextResponse.json({ slug: project.slug, invited: false, error: message }, { status: 409, headers: { "Cache-Control": "no-store" } });
        }
        return redirectToPath(`/projects/${project.slug}?error=${encodeURIComponent(message)}`);
      }
      if (type.includes("application/json")) {
        return NextResponse.json({ slug: project.slug, invited: true }, { status: 201, headers: { "Cache-Control": "no-store" } });
      }
      return redirectToPath(`/projects/${project.slug}?invited=1`);
    }
    if (type.includes("application/json")) {
      return NextResponse.json({ slug: project.slug }, { status: 201, headers: { "Cache-Control": "no-store" } });
    }
    return redirectToPath(`/projects/${project.slug}?posted=1`);
  } catch (error) {
    return projectErrorResponse(request, error, "The project could not be posted.", "/projects/new");
  }
}

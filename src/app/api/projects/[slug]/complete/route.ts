import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { parseOutcomeNote } from "@/lib/project-loop";
import { projectErrorResponse } from "@/lib/project-http";
import { markProjectComplete } from "@/lib/projects";
import { hasSameOrigin, redirectToPath } from "@/lib/request-origin";

export const runtime = "nodejs";

async function readOutcome(request: NextRequest) {
  const type = request.headers.get("content-type") ?? "";
  if (type.includes("application/json")) {
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object" || !("outcome" in body)) return { provided: false, note: null };
    return { provided: true, note: parseOutcomeNote((body as { outcome: unknown }).outcome) };
  }
  const form = await request.formData();
  if (!form.has("outcome")) return { provided: false, note: null };
  return { provided: true, note: parseOutcomeNote(form.get("outcome")) };
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  if (!hasSameOrigin(request)) return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403 });
  const { slug } = await params;
  try {
    const user = await requireUser();
    const result = await markProjectComplete(user, slug, await readOutcome(request));
    if (result.released && user.role === "seeker") {
      const card = await prisma.portfolioItem.findFirst({
        where: { project: { slug }, seekerId: user.id, verificationRevoked: false },
        select: { id: true },
      });
      if (card) {
        const [own, credited] = await Promise.all([
          prisma.portfolioItem.count({ where: { seekerId: user.id, verificationRevoked: false } }),
          prisma.teamOutcomeCredit.count({
            where: { seekerId: user.id, portfolioItem: { verificationRevoked: false, NOT: { seekerId: user.id } } },
          }),
        ]);
        if (own + credited === 1) return redirectToPath(`/portfolio/${card.id}/ready`);
      }
    }
    const query = new URLSearchParams();
    if (result.released) query.set("completed", "1");
    else query.set("notice", result.reason);
    return redirectToPath(`/projects/${slug}/workspace?${query.toString()}`);
  } catch (error) {
    return projectErrorResponse(request, error, "The project could not be completed.", `/projects/${slug}/workspace`);
  }
}

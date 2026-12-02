import { NextRequest, NextResponse } from "next/server";
import { audit, isPlatformAdmin, requirePermission } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { hasSameOrigin, redirectToPath } from "@/lib/request-origin";
import { notify } from "@/lib/notify";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ taskId: string }> },
) {
  if (!hasSameOrigin(request)) return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403 });
  let reviewer: Awaited<ReturnType<typeof requirePermission>>;
  try {
    reviewer = await requirePermission("applications:manage");
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not authorize this request.";
    return NextResponse.json({ error: message }, { status: message === "Unauthorized" ? 401 : 403 });
  }
  const { taskId } = await params;
  const task = await prisma.recruitmentTask.findUnique({
    where: { id: taskId },
    include: { application: { include: { job: { select: { employerId: true, title: true } } } } },
  });
  if (!task) return new NextResponse("Not found", { status: 404 });
  if (!isPlatformAdmin(reviewer) && (reviewer.role !== "employer" || reviewer.id !== task.application.job.employerId)) {
    return new NextResponse("Not found", { status: 404 });
  }
  const form = await request.formData();
  const decision = String(form.get("decision") ?? "");
  const feedback = String(form.get("feedback") ?? "").trim();
  const scoreValue = String(form.get("score") ?? "").trim();
  const score = scoreValue ? Number(scoreValue) : null;
  if (
    !["submitted", "signed"].includes(task.status) ||
    !["approved", "revision_requested"].includes(decision) ||
    (score !== null && (!Number.isInteger(score) || score < 0 || score > 100)) ||
    feedback.length > 4000
  ) {
    return redirectToPath("/employer?recruitmentError=Check%20the%20review%20decision%2C%20score%2C%20and%20feedback.");
  }
  await prisma.recruitmentTask.update({
    where: { id: task.id },
    data: { status: decision, score, feedback: feedback || null },
  });
  await audit("recruitment.task.reviewed", "RecruitmentTask", task.id, reviewer.id, { decision, score });
  try {
    await notify(
      task.application.seekerId,
      decision === "approved" ? "Recruitment step reviewed" : "Recruitment step needs an update",
      `${task.title} for ${task.application.job.title} was ${decision === "approved" ? "approved" : "returned for updates"}.`,
      "email",
    );
  } catch (error) {
    console.error("Recruitment review was saved, but seeker notification failed:", error);
  }
  return redirectToPath("/employer?task=reviewed");
}

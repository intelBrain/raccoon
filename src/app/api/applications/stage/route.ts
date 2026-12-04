import { NextRequest } from "next/server";
import { requirePermission, audit, isPlatformAdmin } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { notify } from "@/lib/notify";
import { redirectToPath } from "@/lib/request-origin";
import { isApplicationStage } from "@/lib/application-policy";
import { awardDecision } from "@/lib/award";

export async function POST(request: NextRequest) {
  const user = await requirePermission("applications:manage");
  const form = await request.formData();
  const id = String(form.get("id") || "");
  const stage = form.get("stage");
  if (!id || !isApplicationStage(stage)) return redirectToPath("/employer?error=invalid-stage");
  const application = await prisma.application.findUniqueOrThrow({
    where: { id },
    include: { job: true },
  });
  if (!isPlatformAdmin(user) && (user.role !== "employer" || application.job.employerId !== user.id)) {
    return redirectToPath("/employer?error=forbidden");
  }
  if (stage === "hired" && application.stage !== "hired") {
    const decision = await awardDecision(application.seekerId, { jobId: application.jobId });
    if (!decision.allowed) {
      return redirectToPath(`/employer?awardError=${encodeURIComponent(decision.message ?? "This person cannot be awarded yet.")}`);
    }
  }
  await prisma.application.update({ where: { id }, data: { stage } });
  await notify(application.seekerId, "Pipeline update", `Your application is now ${stage}.`, "email");
  await audit("application.stage", "Application", id, user.id, { stage });
  return redirectToPath("/employer");
}

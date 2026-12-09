import { NextRequest } from "next/server";
import { requirePermission, audit, isPlatformAdmin } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { notify } from "@/lib/notify";
import { redirectToPath } from "@/lib/request-origin";
import { isApplicationStage } from "@/lib/application-policy";
import { awardDecision } from "@/lib/award";
import { jobPayMinor } from "@/lib/direct-connect-fee-policy";
import { openSuccessFee } from "@/lib/success-fee";
import { closeAwardedJob } from "@/lib/readvertise";

function adminReturn(value: FormDataEntryValue | null) {
  if (typeof value !== "string") return "/admin";
  if (!value.startsWith("/admin") || value.startsWith("//") || value.includes("\\") || value.includes("://")) return "/admin";
  return value.slice(0, 200);
}

export async function POST(request: NextRequest) {
  const user = await requirePermission("applications:manage");
  const form = await request.formData();
  const home = isPlatformAdmin(user) ? adminReturn(form.get("returnTo")) : "/employer";
  const id = String(form.get("id") || "");
  const stage = form.get("stage");
  if (!id || !isApplicationStage(stage)) return redirectToPath(`${home}${home.includes("?") ? "&" : "?"}error=invalid-stage`);
  const application = await prisma.application.findUniqueOrThrow({
    where: { id },
    include: { job: true },
  });
  if (!isPlatformAdmin(user) && (user.role !== "employer" || application.job.employerId !== user.id)) {
    return redirectToPath(`${home}${home.includes("?") ? "&" : "?"}error=forbidden`);
  }
  if (stage === "hired" && application.stage !== "hired") {
    const decision = await awardDecision(application.seekerId, { jobId: application.jobId });
    if (!decision.allowed) {
      return redirectToPath(`${home}${home.includes("?") ? "&" : "?"}error=${encodeURIComponent(decision.message ?? "This person cannot be awarded yet.")}`);
    }
  }
  await prisma.application.update({ where: { id }, data: { stage } });
  if (stage === "hired" && application.stage !== "hired") {
    const paidMinor = jobPayMinor(application.job.salaryMin, application.job.salaryMax);
    if (paidMinor) {
      await openSuccessFee({
        seekerId: application.seekerId,
        employerId: application.job.employerId,
        targetKind: "job",
        targetId: application.jobId,
        label: application.job.title,
        paidMinor,
        currency: application.job.currency,
      });
    }
  }
  if (stage === "hired") await closeAwardedJob(application.jobId, user.id);
  await notify(application.seekerId, "Pipeline update", `Your application is now ${stage}.`, "email");
  await audit("application.stage", "Application", id, user.id, { stage });
  return redirectToPath(home);
}

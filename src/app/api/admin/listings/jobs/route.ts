import { NextResponse, type NextRequest } from "next/server";
import { requirePermission } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { parseJobInput } from "@/lib/job-input";
import { hasSameOrigin, redirectToPath } from "@/lib/request-origin";

export const runtime = "nodejs";

function fail(jobId: string, error: unknown) {
  const message = error instanceof Error ? error.message : "";
  if (message === "Unauthorized") return redirectToPath("/login");
  if (message === "Forbidden") return redirectToPath("/admin/departments");
  const safe = message && message.length <= 240 && !/prisma|sql|stack/i.test(message)
    ? message
    : "The listing could not be saved.";
  return redirectToPath(`/admin/listings/jobs/${encodeURIComponent(jobId)}?error=${encodeURIComponent(safe)}`);
}

export async function POST(request: NextRequest) {
  if (!hasSameOrigin(request)) return new NextResponse("Forbidden", { status: 403 });
  const form = await request.formData();
  const jobId = typeof form.get("jobId") === "string" ? String(form.get("jobId")) : "";
  if (!jobId) return redirectToPath("/admin/listings?error=missing");
  try {
    const user = await requirePermission("hr:jobs");
    const status = form.get("status");
    if (status !== "open" && status !== "closed" && status !== "draft") {
      throw new Error("Choose open, closed, or draft.");
    }
    const parsed = parseJobInput({
      title: form.get("title"),
      descriptionMd: form.get("descriptionMd"),
      location: form.get("location"),
      remote: form.get("remote"),
      jobType: form.get("jobType"),
      experienceLevel: form.get("experienceLevel"),
      skills: form.get("skills"),
      benefits: form.get("benefits"),
      salaryMin: form.get("salaryMin"),
      salaryMax: form.get("salaryMax"),
      currency: form.get("currency"),
      sourceUrl: form.get("sourceUrl"),
      openToFirstProject: form.get("openToFirstProject"),
      responseHours: form.get("responseHours"),
    }, "USD", { minDescription: 2 });
    const existing = await prisma.job.findFirst({ where: { id: jobId, deletedAt: null }, select: { id: true } });
    if (!existing) throw new Error("This job is no longer listed.");
    await prisma.$transaction([
      prisma.job.update({
        where: { id: jobId },
        data: {
          title: parsed.title,
          descriptionMd: parsed.descriptionMd,
          location: parsed.location,
          skills: JSON.stringify(parsed.skills),
          benefits: JSON.stringify(parsed.benefits),
          remote: parsed.remote,
          jobType: parsed.jobType,
          experienceLevel: parsed.experienceLevel,
          salaryMin: parsed.salaryMin,
          salaryMax: parsed.salaryMax,
          currency: parsed.currency,
          source: parsed.source,
          sourceUrl: parsed.sourceUrl,
          openToFirstProject: parsed.openToFirstProject,
          responseHours: parsed.responseHours,
          status,
        },
      }),
      prisma.auditLog.create({
        data: {
          userId: user.id,
          action: "listing.job.updated",
          entity: "Job",
          entityId: jobId,
          metadata: JSON.stringify({ title: parsed.title, status }),
        },
      }),
    ]);
    return redirectToPath(`/admin/listings/jobs/${encodeURIComponent(jobId)}?saved=1`);
  } catch (error) {
    return fail(jobId, error);
  }
}

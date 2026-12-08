import { NextRequest } from "next/server";
import { requirePermission, audit, track } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { slugify } from "@/lib/jobs";
import { parseJobInput } from "@/lib/job-input";
import { redirectToPath } from "@/lib/request-origin";
import { notifyMatchingAlerts } from "@/lib/job-alerts";

export async function POST(request: NextRequest) {
  const user = await requirePermission("jobs:create");
  const form = await request.formData();
  let input;
  try {
    input = parseJobInput(Object.fromEntries(form.entries()), user.currency);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Check the job details and try again.";
    return redirectToPath(`/employer?jobError=${encodeURIComponent(message)}`);
  }
  const job = await prisma.job.create({
    data: {
      employerId: user.id,
      title: input.title,
      slug: slugify(input.title),
      descriptionMd: input.descriptionMd,
      skills: JSON.stringify(input.skills),
      benefits: JSON.stringify(input.benefits),
      location: input.location,
      remote: input.remote,
      jobType: input.jobType,
      experienceLevel: input.experienceLevel,
      openToFirstProject: input.openToFirstProject,
      salaryMin: input.salaryMin,
      salaryMax: input.salaryMax,
      currency: input.currency,
      source: input.source,
      sourceUrl: input.sourceUrl,
      responseHours: input.responseHours,
      status: "open",
    },
  });
  await audit("job.create", "Job", job.id, user.id);
  await track("job_post", user.id);
  await notifyMatchingAlerts([job.id]);
  return redirectToPath("/employer?job=posted");
}

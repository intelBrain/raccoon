import { NextRequest } from "next/server";
import { requirePermission, audit } from "@/lib/auth";
import { parseCsvJobs, slugify } from "@/lib/jobs";
import { prisma } from "@/lib/db";
import { redirectToPath } from "@/lib/request-origin";
import { notifyMatchingAlerts } from "@/lib/job-alerts";

export async function POST(request: NextRequest) {
  const user = await requirePermission("jobs:create");
  const form = await request.formData();
  let rows;
  try {
    rows = parseCsvJobs(String(form.get("csv") || ""), user.currency);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Check the CSV and try again.";
    return redirectToPath(`/employer?jobError=${encodeURIComponent(message)}`);
  }
  const created = await prisma.$transaction(rows.map((row) => prisma.job.create({
    data: {
      employerId: user.id,
      title: row.title,
      slug: slugify(row.title),
      descriptionMd: row.descriptionMd,
      skills: JSON.stringify(row.skills),
      benefits: JSON.stringify(row.benefits),
      location: row.location,
      remote: row.remote,
      jobType: row.jobType,
      experienceLevel: row.experienceLevel,
      salaryMin: row.salaryMin,
      salaryMax: row.salaryMax,
      currency: row.currency,
      source: row.source,
      sourceUrl: row.sourceUrl,
      responseHours: row.responseHours,
      status: "open",
    },
  })));
  await audit("job.bulk", "Job", undefined, user.id, { count: rows.length });
  await notifyMatchingAlerts(created.map((job) => job.id));
  return redirectToPath(`/employer?jobsImported=${rows.length}`);
}

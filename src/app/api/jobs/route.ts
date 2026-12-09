import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { parseJson } from "@/lib/json";
import { requirePermission, audit, track, currentUser, isPlatformAdmin } from "@/lib/auth";
import { slugify } from "@/lib/jobs";
import { parseJobInput } from "@/lib/job-input";
import { notifyMatchingAlerts } from "@/lib/job-alerts";
import { openJobWhere } from "@/lib/listing-visibility";

export async function GET(request: NextRequest) {
  const user = await currentUser();
  const url = request.nextUrl;
  const q = url.searchParams.get("q")?.toLowerCase() ?? "";
  const location = url.searchParams.get("location") ?? "";
  const remote = url.searchParams.get("remote") ?? "";
  const jobs = await prisma.job.findMany({
    where: openJobWhere,
    include: { employer: { select: { employer: { select: { companyName: true } } } } },
    orderBy: [{ boostedUntil: "desc" }, { createdAt: "desc" }],
  });
  const filtered = jobs.filter((job) => {
    const hay = `${job.title} ${job.descriptionMd} ${job.skills}`.toLowerCase();
    if (q && !hay.includes(q)) return false;
    if (location && !job.location.toLowerCase().includes(location.toLowerCase())) return false;
    if (remote && job.remote !== remote) return false;
    return true;
  });
  return NextResponse.json({
    jobs: filtered.map((job) => ({
      ...job,
      ...(isPlatformAdmin(user) || user?.id === job.employerId ? {} : { views: undefined }),
      skills: parseJson<string[]>(job.skills, []),
      company: job.employer.employer?.companyName,
    })),
  });
}

export async function POST(request: NextRequest) {
  const user = await requirePermission("jobs:create");
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "Complete job details are required." }, { status: 400 });
  }
  let input;
  try {
    input = parseJobInput(body as Record<string, unknown>, user.currency);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Check the job details and try again.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
  const job = await prisma.job.create({
    data: {
      employerId: user.id,
      title: input.title,
      slug: slugify(input.title),
      descriptionMd: input.descriptionMd,
      skills: JSON.stringify(input.skills),
      location: input.location,
      remote: input.remote,
      jobType: input.jobType,
      experienceLevel: input.experienceLevel,
      openToFirstProject: input.openToFirstProject,
      salaryMin: input.salaryMin,
      salaryMax: input.salaryMax,
      currency: input.currency,
      benefits: JSON.stringify(input.benefits),
      source: input.source,
      sourceUrl: input.sourceUrl,
      responseHours: input.responseHours,
      screeningJson: JSON.stringify([]),
      status: "open",
    },
  });
  await audit("job.create", "Job", job.id, user.id);
  await track("job_post", user.id, { jobId: job.id });
  await notifyMatchingAlerts([job.id]);
  return NextResponse.json({ job });
}

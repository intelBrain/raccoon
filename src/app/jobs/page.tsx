import { prisma } from "@/lib/db";
import { parseJson } from "@/lib/json";
import { JobsBoard, type ListedJob } from "@/components/jobs-board";
import { openJobWhere } from "@/lib/listing-visibility";
import { cachedRead } from "@/lib/read-cache";
import { isEmployerVerified } from "@/lib/verification";

export const revalidate = 60;

export default async function JobsPage() {
  const jobs = await cachedRead("jobs:open-list", 60_000, () => prisma.job.findMany({
    where: openJobWhere,
    select: {
      slug: true,
      title: true,
      location: true,
      remote: true,
      jobType: true,
      experienceLevel: true,
      openToFirstProject: true,
      salaryMin: true,
      salaryMax: true,
      currency: true,
      skills: true,
      employer: { select: { name: true, kycStatus: true, employer: { select: { companyName: true } } } },
    },
    orderBy: [{ boostedUntil: "desc" }, { createdAt: "desc" }],
  }));
  const listed: ListedJob[] = jobs.map((job) => ({
    slug: job.slug,
    title: job.title,
    location: job.location,
    remote: job.remote,
    jobType: job.jobType,
    experienceLevel: job.experienceLevel,
    openToFirstProject: job.openToFirstProject,
    salaryMin: job.salaryMin,
    salaryMax: job.salaryMax,
    currency: job.currency,
    company: job.employer.employer?.companyName ?? job.employer.name,
    verified: isEmployerVerified(job.employer.kycStatus),
    skills: parseJson<string[]>(job.skills, []),
  }));
  return <JobsBoard jobs={listed} />;
}

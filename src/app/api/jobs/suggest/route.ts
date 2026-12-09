import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { parseJson } from "@/lib/json";
import { suggestJobs } from "@/lib/job-suggestions";
import { openJobWhere } from "@/lib/listing-visibility";

function skillText(value: string) {
  const parsed = parseJson<unknown>(value, []);
  if (!Array.isArray(parsed)) return "";
  return parsed.filter((item): item is string => typeof item === "string").join(" ");
}

export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams.get("q") ?? "";
  const jobs = await prisma.job.findMany({
    where: openJobWhere,
    select: {
      title: true,
      slug: true,
      location: true,
      skills: true,
      employer: { select: { employer: { select: { companyName: true } }, name: true } },
    },
    orderBy: { createdAt: "desc" },
  });
  const result = suggestJobs(jobs.map((job) => ({
    title: job.title,
    company: job.employer.employer?.companyName || job.employer.name,
    location: job.location,
    slug: job.slug,
    skills: skillText(job.skills),
  })), q);
  return NextResponse.json({
    suggestions: result.suggestions.map((job) => ({
      title: job.title,
      company: job.company,
      location: job.location,
      slug: job.slug,
    })),
    matched: result.matched,
  }, { headers: { "Cache-Control": "no-store" } });
}

import Link from "next/link";
import { prisma } from "@/lib/db";
import { parseJson } from "@/lib/json";
import { formatProjectMoney, rankOpenProjects } from "@/lib/project-loop";
import { openJobWhere, openProjectWhere } from "@/lib/listing-visibility";
import { cachedRead } from "@/lib/read-cache";
import { roleTypeLabel, workStyleLabel } from "@/lib/job-input";
import { ProjectApply, ProjectPostButton, ProjectsFilter } from "@/components/projects-browser";

export const revalidate = 60;

export default async function ProjectsPage() {
  const [projects, jobs] = await Promise.all([
    cachedRead("projects:open", 60_000, () => prisma.project.findMany({
      where: openProjectWhere,
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        slug: true,
        title: true,
        deliverables: true,
        timeline: true,
        budgetMinor: true,
        currency: true,
        skills: true,
        experienceFit: true,
        createdAt: true,
        employer: { select: { name: true, employer: { select: { companyName: true } } } },
      },
    })),
    cachedRead("projects:open-jobs", 60_000, () => prisma.job.findMany({
      where: openJobWhere,
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        slug: true,
        title: true,
        location: true,
        remote: true,
        jobType: true,
        skills: true,
        employer: { select: { name: true, employer: { select: { companyName: true } } } },
      },
    })),
  ]);
  const ordered = rankOpenProjects(
    projects.map((project) => ({
      project,
      skills: parseJson<string[]>(project.skills, []),
      createdAt: project.createdAt.getTime(),
    })),
    [],
  );
  const openJobs = jobs.map((job) => ({
    job,
    skills: parseJson<string[]>(job.skills, []),
    company: job.employer.employer?.companyName ?? job.employer.name,
  }));

  return (
    <div className="space-y-6">
      <header className="grid gap-4">
        <h1 className="text-3xl font-semibold tracking-tight">Projects</h1>
        <div className="flex flex-wrap gap-2">
          <ProjectPostButton />
        </div>
      </header>
      <ProjectsFilter />
      <p className="page-note" data-project-fallback hidden>Nothing matched. Showing open projects.</p>
      {ordered.length === 0 && openJobs.length === 0 ? <p className="page-note">No open jobs or projects yet.</p> : null}
      <section className="grid gap-2" aria-label="Open projects">
        <h2 className="text-lg font-semibold">Projects</h2>
        {ordered.length === 0 ? <p className="text-sm text-[var(--muted)]">No open projects.</p> : (
          <div className="scan-list">
            {ordered.map(({ project, skills }) => {
              const company = project.employer.employer?.companyName ?? project.employer.name;
              const haystack = `${project.title} ${project.deliverables} ${project.timeline} ${company} ${skills.join(" ")}`.toLowerCase();
              return (
                <div
                  key={project.id}
                  className="scan-row"
                  data-project-row
                  data-search={haystack}
                  data-skills={skills.join(",").toLowerCase()}
                  data-budget={project.budgetMinor}
                >
                  <div className="scan-row-main">
                    <Link href={`/projects/${project.slug}`} className="scan-row-title" prefetch={false}>Project · {project.title}</Link>
                    <p className="scan-row-meta">{company} · {project.timeline} · <span className="font-semibold">{formatProjectMoney(project.budgetMinor, project.currency)}</span></p>
                    {project.experienceFit === "first-project" ? <p className="scan-row-next">Good first project</p> : null}
                    <p className="scan-row-next">{skills.join(", ")}</p>
                  </div>
                  <ProjectApply projectId={project.id} slug={project.slug} />
                </div>
              );
            })}
          </div>
        )}
      </section>
      <section className="grid gap-2" aria-label="Open jobs">
        <h2 className="text-lg font-semibold">Jobs</h2>
        {openJobs.length === 0 ? <p className="text-sm text-[var(--muted)]">No open jobs.</p> : (
          <div className="scan-list">
            {openJobs.map(({ job, skills, company }) => {
              const haystack = `${job.title} ${job.location} ${company} ${skills.join(" ")}`.toLowerCase();
              return (
                <Link
                  key={job.id}
                  href={`/jobs/${job.slug}`}
                  className="scan-row"
                  prefetch={false}
                  data-project-job
                  data-search={haystack}
                  data-skills={skills.join(",").toLowerCase()}
                >
                  <span className="scan-row-main">
                    <span className="scan-row-title">Job · {job.title}</span>
                    <span className="scan-row-meta">{company} · {job.location} · {workStyleLabel(job.remote)} · {roleTypeLabel(job.jobType)}</span>
                    {skills.length ? <span className="scan-row-next">{skills.join(", ")}</span> : null}
                  </span>
                </Link>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

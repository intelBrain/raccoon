import Link from "next/link";
import { ProjectMoney } from "@/components/project-money";
import { currentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { parseJson } from "@/lib/json";
import { matchReason, matchingSkillNames, rankOpenProjects, similarCompletedCount } from "@/lib/project-loop";
import { openJobWhere, openProjectWhere } from "@/lib/listing-visibility";
import { Button } from "@/components/ui";

export const dynamic = "force-dynamic";

const WORK_TYPES = ["Design", "Engineering", "Writing", "Marketing", "Data", "Operations"] as const;

function budgetMajor(value: string | undefined) {
  const raw = value?.trim() ?? "";
  if (!raw || !/^\d+(\.\d{1,2})?$/.test(raw)) return null;
  const [whole, fraction = ""] = raw.split(".");
  const minor = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  if (!Number.isSafeInteger(minor)) return null;
  return minor;
}

export default async function ProjectsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; skill?: string; budgetMin?: string; budgetMax?: string; type?: string }>;
}) {
  const filters = await searchParams;
  const user = await currentUser();
  const seekerSkills = parseJson<string[]>(user?.seeker?.skills ?? "[]", []);
  const [projects, applications, portfolioItems, jobs] = await Promise.all([
    prisma.project.findMany({
      where: openProjectWhere,
      include: { employer: { include: { employer: true } } },
      orderBy: { createdAt: "desc" },
    }),
    user?.role === "seeker"
      ? prisma.projectApplication.findMany({ where: { seekerId: user.id }, select: { projectId: true } })
      : Promise.resolve([]),
    user?.role === "seeker"
      ? prisma.portfolioItem.findMany({ where: { seekerId: user.id, verificationRevoked: false }, select: { skills: true } })
      : Promise.resolve([]),
    prisma.job.findMany({
      where: openJobWhere,
      include: { employer: { include: { employer: true } } },
      orderBy: { createdAt: "desc" },
    }),
  ]);
  const portfolioSkills = portfolioItems.map((item) => parseJson<string[]>(item.skills, []));
  const applied = new Set(applications.map((item) => item.projectId));
  const q = filters.q?.trim().toLowerCase() ?? "";
  const skill = filters.skill?.trim().toLowerCase() ?? "";
  const type = WORK_TYPES.find((item) => item.toLowerCase() === (filters.type ?? "").trim().toLowerCase()) ?? "";
  const budgetMin = budgetMajor(filters.budgetMin);
  const budgetMax = budgetMajor(filters.budgetMax);
  const filtersEmpty = q.length === 0 && skill.length === 0 && type.length === 0 && budgetMin === null && budgetMax === null;
  const matched = projects.filter((project) => {
    const skills = parseJson<string[]>(project.skills, []);
    const company = project.employer.employer?.companyName ?? project.employer.name;
    const haystack = `${project.title} ${project.deliverables} ${project.timeline} ${company} ${skills.join(" ")}`.toLowerCase();
    if (q && !haystack.includes(q)) return false;
    if (skill && !skills.some((item) => item.toLowerCase().includes(skill))) return false;
    if (type && !haystack.includes(type.toLowerCase())) return false;
    if (budgetMin !== null && project.budgetMinor < budgetMin) return false;
    if (budgetMax !== null && project.budgetMinor > budgetMax) return false;
    return true;
  });
  const showingOpen = !filtersEmpty && matched.length === 0 && projects.length > 0;
  const source = filtersEmpty || showingOpen ? projects : matched;
  const referenceSkills = user?.role === "seeker" ? seekerSkills : [];
  const listed = rankOpenProjects(
    source.map((project) => {
      const skills = parseJson<string[]>(project.skills, []);
      const overlap = matchingSkillNames(skills, referenceSkills);
      return {
        project,
        skills,
        overlap,
        createdAt: project.createdAt.getTime(),
        similarCompleted: similarCompletedCount(portfolioSkills, overlap),
      };
    }),
    referenceSkills,
  );
  const openJobs = jobs.filter((job) => {
    const skills = parseJson<string[]>(job.skills, []);
    const company = job.employer.employer?.companyName ?? job.employer.name;
    const haystack = `${job.title} ${job.descriptionMd} ${job.location} ${company} ${skills.join(" ")}`.toLowerCase();
    if (q && !haystack.includes(q)) return false;
    if (skill && !skills.some((item) => item.toLowerCase().includes(skill))) return false;
    if (type && !haystack.includes(type.toLowerCase())) return false;
    return true;
  });
  const preferFirst = user?.role === "seeker" && (user.seeker?.careerStage === "student" || user.seeker?.careerStage === "early-career");
  const ordered = preferFirst
    ? [...listed].sort((left, right) => Number(right.project.experienceFit === "first-project") - Number(left.project.experienceFit === "first-project"))
    : listed;

  return (
    <div className="space-y-6">
      <header className="grid gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Projects</h1>
          {preferFirst && ordered.some((item) => item.project.experienceFit === "first-project") ? (
            <p className="context-nudge">Good first projects are listed first.</p>
          ) : null}
        </div>
        <div className="flex flex-wrap gap-2">
          {user?.role === "employer" || !user ? <Button href="/projects/new" className="promise-cta">Post a project</Button> : null}
        </div>
      </header>
      <form className="project-filters">
        <label>
          <span>Search</span>
          <input name="q" defaultValue={filters.q ?? ""} placeholder="Title, company, or deliverable" />
        </label>
        <label>
          <span>Skill</span>
          <input name="skill" defaultValue={filters.skill ?? ""} placeholder="Design" />
        </label>
        <label>
          <span>Type</span>
          <select name="type" defaultValue={type}>
            <option value="">Any type</option>
            {WORK_TYPES.map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
        </label>
        <label>
          <span>Budget from</span>
          <input name="budgetMin" inputMode="decimal" defaultValue={filters.budgetMin ?? ""} placeholder="100" />
        </label>
        <label>
          <span>Budget to</span>
          <input name="budgetMax" inputMode="decimal" defaultValue={filters.budgetMax ?? ""} placeholder="5000" />
        </label>
        <button className="button-primary promise-cta" type="submit">Search</button>
      </form>
      <p className="text-xs text-[var(--muted)]">Budget filters use the number stored on the project, in that project&apos;s currency. Type matches the title, skills, or deliverables.</p>
      {showingOpen ? <p className="page-note">Nothing matched that search. These are the open projects.</p> : null}
      {ordered.length === 0 && openJobs.length === 0 ? (
        <p className="page-note">No open jobs or projects yet.</p>
      ) : null}
      <section className="grid gap-2" aria-label="Open projects">
        <h2 className="text-lg font-semibold">Projects</h2>
        {ordered.length === 0 ? <p className="text-sm text-[var(--muted)]">No open projects.</p> : (
          <div className="scan-list">
            {ordered.map(({ project, skills, overlap, similarCompleted }) => {
              const company = project.employer.employer?.companyName ?? project.employer.name;
              return (
                <div key={project.id} className="scan-row">
                  <div className="scan-row-main">
                    <Link href={`/projects/${project.slug}`} className="scan-row-title">Project · {project.title}</Link>
                    <p className="scan-row-meta">{company} · {project.timeline} · <ProjectMoney amountMinor={project.budgetMinor} currency={project.currency} /></p>
                    {project.experienceFit === "first-project" ? <p className="scan-row-next">Good first project</p> : null}
                    <p className="scan-row-next">{skills.join(", ")}</p>
                    {user?.role === "seeker" ? <p className="scan-row-next">{matchReason(overlap, similarCompleted)}</p> : null}
                  </div>
                  {user?.role === "seeker" ? (
                    applied.has(project.id) ? <p className="text-sm text-[var(--muted)]">Applied</p> : (
                      <form action={`/api/projects/${project.slug}/apply`} method="post">
                        <button className="button-primary promise-cta">Apply</button>
                      </form>
                    )
                  ) : user ? null : (
                    <Button href={`/login?redirectTo=${encodeURIComponent(`/projects/${project.slug}`)}`}>Sign in to apply</Button>
                  )}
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
            {openJobs.map((job) => {
              const company = job.employer.employer?.companyName ?? job.employer.name;
              const skills = parseJson<string[]>(job.skills, []);
              return (
                <Link key={job.id} href={`/jobs/${job.slug}`} className="scan-row">
                  <span className="scan-row-main">
                    <span className="scan-row-title">Job · {job.title}</span>
                    <span className="scan-row-meta">{company} · {job.location} · {job.remote} · {job.jobType}</span>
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

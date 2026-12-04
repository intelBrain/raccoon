import Link from "next/link";
import { ProjectMoney } from "@/components/project-money";
import { RecentResults } from "@/components/recent-results";
import { currentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { parseJson } from "@/lib/json";
import { matchReason, matchingSkillNames, publishedOutcome, rankOpenProjects, savedTimeZone, similarCompletedCount } from "@/lib/project-loop";
import { Badge, Button, Card } from "@/components/ui";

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
  const [projects, applications, portfolioItems, results] = await Promise.all([
    prisma.project.findMany({
      where: { status: "open" },
      include: { employer: { include: { employer: true } } },
      orderBy: { createdAt: "desc" },
    }),
    user?.role === "seeker"
      ? prisma.projectApplication.findMany({ where: { seekerId: user.id }, select: { projectId: true } })
      : Promise.resolve([]),
    user?.role === "seeker"
      ? prisma.portfolioItem.findMany({ where: { seekerId: user.id, verificationRevoked: false }, select: { skills: true } })
      : Promise.resolve([]),
    prisma.portfolioItem.findMany({
      where: { verificationRevoked: false },
      orderBy: { completedAt: "desc" },
      take: 4,
      select: { id: true, title: true, skills: true, outcomeSummary: true, deliverablesSummary: true, completedAt: true },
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

  return (
    <div className="space-y-6">
      <header className="grid gap-4">
        <div>
          <p className="eyebrow-label">PROJECTS</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">Open projects</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-[var(--secondary)]">
            Each card shows the skills, budget, and timeline. Apply in one click. You are paid when both sides mark the work complete and Paystack confirms the charge.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {user?.role === "employer" ? <Button href="/projects/new" className="promise-cta">Post a project</Button> : null}
          {!user ? <Button href="/register?role=employer" className="promise-cta">Post a project</Button> : null}
          <Button href="/portfolio" variant="ghost">Recent results</Button>
        </div>
      </header>
      <RecentResults
        items={results.map((item) => ({
          id: item.id,
          title: item.title,
          skills: item.skills,
          outcome: publishedOutcome(item.outcomeSummary, item.deliverablesSummary),
          completedAt: item.completedAt,
        }))}
        timeZone={savedTimeZone(user?.attributes)}
      />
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
      {listed.length === 0 ? (
        <div className="empty-state">
          <h2>No open projects yet</h2>
          <p>When a business posts deliverables, skills, a timeline, and a budget, the card shows up here.</p>
          {user?.role === "seeker" ? null : <Button href={user?.role === "employer" ? "/projects/new" : "/register?role=employer"}>Post a project</Button>}
        </div>
      ) : null}
      <div className="grid gap-4">
        {listed.map(({ project, skills, overlap, similarCompleted }) => {
          const company = project.employer.employer?.companyName ?? project.employer.name;
          return (
            <Card key={project.id} className="project-card grid gap-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <Link href={`/projects/${project.slug}`} className="text-lg font-semibold hover:text-[var(--brand-green)]">{project.title}</Link>
                  <p className="mt-1 text-sm text-[var(--muted)]">{company}</p>
                </div>
                <p className="text-sm font-semibold"><ProjectMoney amountMinor={project.budgetMinor} currency={project.currency} /></p>
              </div>
              <p className="text-sm text-[var(--secondary)]">{project.timeline}</p>
              <p className="line-clamp-3 text-sm text-[var(--secondary)]">{project.deliverables}</p>
              <div className="project-card-skills">
                {skills.map((item) => <Badge key={item}>{item}</Badge>)}
              </div>
              {user?.role === "seeker" ? <p className="match-reason">{matchReason(overlap, similarCompleted)}</p> : null}
              {user?.role === "seeker" ? (
                applied.has(project.id) ? <p className="text-sm text-[var(--muted)]">You applied.</p> : (
                  <form action={`/api/projects/${project.slug}/apply`} method="post">
                    <button className="button-primary promise-cta w-full sm:w-auto">Apply</button>
                  </form>
                )
              ) : user ? null : (
                <Button href={`/login?redirectTo=${encodeURIComponent(`/projects/${project.slug}`)}`} className="w-full sm:w-auto">Sign in to apply</Button>
              )}
            </Card>
          );
        })}
      </div>
    </div>
  );
}

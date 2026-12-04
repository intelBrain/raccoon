import Link from "next/link";
import { prisma } from "@/lib/db";
import { parseJson } from "@/lib/json";
import { Badge, Card } from "@/components/ui";
import { currentUser, isPlatformAdmin } from "@/lib/auth";
import { matchScore } from "@/lib/matching";
import { isEmployerVerified } from "@/lib/verification";
import { VerifiedBadge } from "@/components/verified-badge";
import { JobSearchField } from "@/components/job-search-field";

export const dynamic = "force-dynamic";

export default async function JobsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; location?: string; remote?: string }>;
}) {
  const filters = await searchParams;
  const user = await currentUser();
  const skills = parseJson<string[]>(user?.seeker?.skills ?? "[]", []);
  const jobs = await prisma.job.findMany({
    where: { status: "open", deletedAt: null },
    include: { employer: { include: { employer: true } } },
    orderBy: [{ boostedUntil: "desc" }, { createdAt: "desc" }],
  });
  const q = filters.q?.toLowerCase().trim() ?? "";
  const visible = jobs.filter((job) => {
    const company = job.employer.employer?.companyName ?? job.employer.name;
    const skills = parseJson<string[]>(job.skills, []).join(" ");
    const haystack = `${job.title} ${job.descriptionMd} ${job.location} ${company} ${skills}`.toLowerCase();
    if (q && !haystack.includes(q)) return false;
    if (filters.location && !job.location.toLowerCase().includes(filters.location.toLowerCase())) return false;
    if (filters.remote && job.remote !== filters.remote) return false;
    return true;
  });
  const showingOpenRoles = visible.length === 0 && jobs.length > 0;
  const listed = showingOpenRoles ? jobs : visible;
  const canSeeAnyViews = isPlatformAdmin(user);

  return (
    <div className="jobs-page space-y-8">
      <header className="jobs-heading grid gap-6 rounded-3xl px-6 py-8 sm:px-9 sm:py-10 md:grid-cols-[minmax(0,1fr)_13rem] md:items-center">
        <div>
          <p className="eyebrow-label">FIND YOUR NEXT MOVE</p>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">Open roles, real possibilities.</h1>
          <p className="mt-2 max-w-2xl text-sm text-slate-500">
            Search opportunities that fit your skills, your ambitions, and the way you want to work.
          </p>
          <p className="mt-5 text-sm font-medium text-slate-600">{(showingOpenRoles ? jobs.length : visible.length).toLocaleString()} opportunities to explore</p>
        </div>
        <aside className="jobs-heading-aside hidden md:block">
          <span className="eyebrow-label">MAKE IT YOURS</span>
          <p className="mt-2 text-base font-semibold leading-6">A better fit starts with what matters to you.</p>
          <p className="mt-2 text-xs leading-5 text-slate-500">Choose your role, location, and work style below.</p>
        </aside>
      </header>
      <form className="jobs-filter grid gap-3 rounded-2xl border p-3 md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,0.8fr)_auto]">
        <label className="filter-field">
          <span>Role or skill</span>
          <JobSearchField initial={filters.q ?? ""} placeholder="e.g. product designer" label="Role or skill" />
        </label>
        <label className="filter-field">
          <span>Location</span>
          <input name="location" defaultValue={filters.location} placeholder="City, country, or anywhere" />
        </label>
        <label className="filter-field">
          <span>Work style</span>
          <select name="remote" defaultValue={filters.remote}>
            <option value="">Any style</option>
            <option value="remote">Remote</option>
            <option value="hybrid">Hybrid</option>
            <option value="onsite">On-site</option>
          </select>
        </label>
        <button className="button-primary min-h-12 self-end rounded-xl px-6 text-sm font-semibold transition">
          Search roles
        </button>
      </form>
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold tracking-tight">Recommended opportunities</h2>
        <div className="flex flex-wrap gap-4">
          <Link className="quiet-link text-sm" href="/projects">Browse projects</Link>
          {user?.role === "employer" ? <Link className="quiet-link text-sm" href="/employer">Manage your roles</Link> : null}
        </div>
      </div>
      {showingOpenRoles ? (
        <p className="page-note">
          Nothing matched that search. These are open roles you can explore.
        </p>
      ) : null}
      <div className="grid gap-4">
        {listed.map((job) => {
          const jobSkills = parseJson<string[]>(job.skills, []);
          const score = user?.role === "seeker" ? matchScore(skills, jobSkills, user.seeker?.resumeText ?? "") : null;
          const canSeeViews = canSeeAnyViews || user?.id === job.employerId;
          return (
            <Link key={job.id} href={`/jobs/${job.slug}`} className="job-result-link">
              <Card className="job-result-card">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex min-w-0 items-start gap-4">
                    <span className="company-avatar" aria-hidden="true">{(job.employer.employer?.companyName ?? "N").slice(0, 1).toUpperCase()}</span>
                    <div className="min-w-0">
                      <h2 className="text-lg font-semibold tracking-tight">{job.title}</h2>
                      <p className="mt-1 text-sm text-slate-500">
                        {job.employer.employer?.companyName}
                        {isEmployerVerified(job.employer.kycStatus) ? (
                          <>{" "}<VerifiedBadge size="sm" variant="employer" label="Human Resources-verified employer" /></>
                        ) : null}
                        {" "}<span aria-hidden="true">·</span> {job.location}
                      </p>
                    </div>
                  </div>
                  {score !== null ? <Badge>{score}% match</Badge> : null}
                </div>
                <div className="mt-4 flex flex-wrap gap-2">
                  <span className="job-meta-pill">{job.remote}</span>
                  <span className="job-meta-pill">{job.jobType}</span>
                  <span className="job-meta-pill">{job.experienceLevel}</span>
                  {job.salaryMin || job.salaryMax ? (
                    <span className="job-salary">
                      {job.salaryMin?.toLocaleString() ?? "—"} – {job.salaryMax?.toLocaleString() ?? "—"} {job.currency}
                    </span>
                  ) : null}
                  {canSeeViews ? <span className="job-views">{job.views.toLocaleString()} views</span> : null}
                </div>
                {jobSkills.length ? <div className="mt-4 flex flex-wrap gap-2">
                  {jobSkills.map((skill) => (
                    <span key={skill} className="job-skill">
                      {skill}
                    </span>
                  ))}
                </div> : null}
              </Card>
            </Link>
          );
        })}
        {listed.length === 0 ? (
          <Card className="py-12 text-center">
            <h2 className="text-lg font-semibold">No roles match this search yet</h2>
            <p className="mt-2 text-sm text-slate-500">Try another title or location, or clear a filter to see more opportunities.</p>
            <Link className="mt-4 inline-flex text-sm font-semibold text-emerald-700" href="/jobs">Clear filters →</Link>
          </Card>
        ) : null}
      </div>
    </div>
  );
}

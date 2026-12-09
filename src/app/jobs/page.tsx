import Link from "next/link";
import { prisma } from "@/lib/db";
import { parseJson } from "@/lib/json";
import { ExampleJobCards } from "@/components/example-cards";
import { Badge, Card } from "@/components/ui";
import { currentUser, isPlatformAdmin } from "@/lib/auth";
import { matchScore } from "@/lib/matching";
import { isJuniorRole } from "@/lib/pathways";
import { isEmployerVerified } from "@/lib/verification";
import { VerifiedBadge } from "@/components/verified-badge";
import { JobSearchField } from "@/components/job-search-field";
import { alertLabel, jobsSearchPath, parseAlertQuery } from "@/lib/job-watch";
import { openJobWhere } from "@/lib/listing-visibility";

export const dynamic = "force-dynamic";

const alertMessages: Record<string, string> = {
  saved: "Search saved.",
  exists: "You are already watching this search.",
  limit: "You can keep up to 8 role alerts. Remove one from your workspace to add another.",
  invalid: "That search could not be saved. Choose a work style and try again.",
  talent: "Role alerts are available on talent accounts.",
};

export default async function JobsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; location?: string; remote?: string; junior?: string; alert?: string; saved?: string }>;
}) {
  const filters = await searchParams;
  const user = await currentUser();
  const skills = parseJson<string[]>(user?.seeker?.skills ?? "[]", []);
  const watchQuery = parseAlertQuery({
    q: filters.q,
    location: filters.location,
    remote: filters.remote === "remote" || filters.remote === "hybrid" || filters.remote === "onsite" ? filters.remote : "",
    junior: filters.junior,
  }) ?? { q: "", location: "", remote: "" as const, junior: false };
  const savedJobIds = user?.role === "seeker"
    ? new Set((await prisma.savedJob.findMany({ where: { userId: user.id }, select: { jobId: true } })).map((item) => item.jobId))
    : new Set<string>();
  const alertMessage = filters.alert ? alertMessages[filters.alert] : undefined;
  const loginTarget = jobsSearchPath(watchQuery);
  const jobs = await prisma.job.findMany({
    where: openJobWhere,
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
    if (filters.junior === "1" && !isJuniorRole(job)) return false;
    return true;
  });
  const showingOpenRoles = visible.length === 0 && jobs.length > 0;
  const listed = showingOpenRoles ? jobs : visible;
  const canSeeAnyViews = isPlatformAdmin(user);

  return (
    <div className="jobs-page space-y-8">
      <header className="jobs-heading rounded-3xl px-6 py-8 sm:px-9 sm:py-10">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Open roles</h1>
        <p className="mt-3 text-sm font-medium text-slate-600">{(showingOpenRoles ? jobs.length : visible.length).toLocaleString()} open</p>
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
      {alertMessage ? (
        <p role="status" className={filters.alert === "saved" || filters.alert === "exists"
          ? "rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
          : "rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"}>
          {alertMessage}
        </p>
      ) : null}
      {filters.saved === "missing" ? <p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">That role is no longer open.</p> : null}
      {filters.saved === "talent" ? <p role="status" className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700">Saving a role is available on talent accounts.</p> : null}
      {user?.role === "seeker" ? (
        <form action="/api/jobs/alerts" method="post" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3">
          <p className="text-sm text-slate-600">Email me when a role matches <span className="font-semibold text-slate-800">{alertLabel(watchQuery)}</span>.</p>
          <input type="hidden" name="q" value={watchQuery.q} />
          <input type="hidden" name="location" value={watchQuery.location} />
          <input type="hidden" name="remote" value={watchQuery.remote} />
          {watchQuery.junior ? <input type="hidden" name="junior" value="1" /> : null}
          <button className="button-ghost min-h-11 rounded-full px-4 text-sm">Watch this search</button>
        </form>
      ) : (
        <p className="text-sm text-slate-500">
          <Link className="quiet-link" href={`/login?redirectTo=${encodeURIComponent(loginTarget)}`}>Sign in</Link>
          {" "}to save this search.
        </p>
      )}
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold tracking-tight">Roles</h2>
        <div className="flex flex-wrap gap-4">
          <Link className="quiet-link text-sm" href="/projects">Browse projects</Link>
          <Link className="quiet-link text-sm" href={filters.junior === "1" ? "/jobs" : "/jobs?junior=1"}>{filters.junior === "1" ? "All roles" : "Junior-friendly"}</Link>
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
                  <span className="flex flex-wrap items-center gap-2">
                    {savedJobIds.has(job.id) ? <Badge>Saved</Badge> : null}
                    {score !== null ? <Badge>{score}% match</Badge> : null}
                  </span>
                </div>
                <div className="mt-4 flex flex-wrap gap-2">
                  <span className="job-meta-pill">{job.remote}</span>
                  <span className="job-meta-pill">{job.jobType}</span>
                  <span className="job-meta-pill">{job.experienceLevel}</span>
                  {isJuniorRole(job) ? <span className="job-meta-pill">Junior-friendly</span> : null}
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
        {jobs.length === 0 ? (
          <ExampleJobCards note="Example. No open roles yet. A real card shows the studio, work style, pay, and skills." />
        ) : listed.length === 0 ? (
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

import { redirect } from "next/navigation";
import { currentUser, isPlatformAdmin } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { Button, Card, Field } from "@/components/ui";
import { VerifiedBadge } from "@/components/verified-badge";
import { parseJson } from "@/lib/json";
import { isEmployerVerified, isSeekerVerified } from "@/lib/verification";
import Link from "next/link";
import { APPLICATION_STAGES } from "@/lib/application-policy";
import { EXPERIENCE_LEVELS, JOB_CURRENCIES, JOB_TYPES, WORK_ARRANGEMENTS } from "@/lib/job-input";
import { RecruitmentTaskManager } from "@/components/recruitment-task-manager";

export const dynamic = "force-dynamic";

export default async function EmployerHome({
  searchParams,
}: {
  searchParams: Promise<{ jobError?: string; job?: string; jobsImported?: string; recruitmentError?: string; task?: string }>;
}) {
  const query = await searchParams;
  const user = await currentUser();
  if (!user) redirect("/login");
  if (user.role === "admin" && !isPlatformAdmin(user)) redirect("/admin/departments");
  if (user.role !== "employer" && !isPlatformAdmin(user)) redirect("/seeker");
  const jobs = await prisma.job.findMany({
    where: { employerId: user.id, deletedAt: null },
    include: { applications: { include: { seeker: { include: { seeker: true } }, recruitmentTasks: { orderBy: { createdAt: "desc" } } } } },
    orderBy: { createdAt: "desc" },
  });
  const applications = jobs.flatMap((job) => job.applications.map((application) => ({ ...application, job })));
  const liveJobs = jobs.filter((job) => job.status === "open").length;
  const totalViews = jobs.reduce((total, job) => total + job.views, 0);

  return (
    <div className="employer-workspace space-y-6">
      <header className="workspace-hero flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow-label">YOUR HIRING HQ</p>
          <h1 className="mt-2 flex flex-wrap items-center gap-2 text-3xl font-semibold tracking-tight">
            Employer workspace
            {isEmployerVerified(user.kycStatus) ? (
              <VerifiedBadge variant="employer" label="Human Resources-verified employer" />
            ) : null}
          </h1>
          <p className="mt-2 text-sm text-slate-500">
            {user.employer?.companyName} · Company review: {user.kycStatus}
          </p>
        </div>
        <Button href="#post-job" className="min-h-11 rounded-xl px-5">Post a job</Button>
      </header>
      <nav className="dashboard-section-nav" aria-label="Employer dashboard sections">
        <Link href="#employer-overview">Overview</Link>
        <Link href="#employer-performance">Job performance</Link>
        <Link href="#post-job">Post a job</Link>
        <Link href="#bulk-upload">Bulk upload</Link>
        <Link href="#applicant-pipeline">Applicant pipeline</Link>
      </nav>
      <section id="employer-overview" aria-label="Hiring overview" className="dashboard-metrics-grid grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <WorkspaceStat label="Live roles" value={liveJobs.toLocaleString()} detail={`${jobs.length} total job posts`} />
        <WorkspaceStat label="Applicants" value={applications.length.toLocaleString()} detail="Across all your roles" />
        <WorkspaceStat label="Job views" value={totalViews.toLocaleString()} detail="People exploring your roles" />
        <WorkspaceStat label="Shortlisted" value={applications.filter((item) => item.stage === "shortlisted").length.toLocaleString()} detail="Candidates ready for next steps" />
      </section>
      {query.jobError ? <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{query.jobError}</p> : null}
      {query.recruitmentError ? <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{query.recruitmentError}</p> : null}
      {query.task ? <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">Recruitment step updated successfully.</p> : null}
      {query.job === "posted" ? <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">Your job is live and accepting applications.</p> : null}
      {query.jobsImported ? <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{query.jobsImported} jobs imported and published.</p> : null}
      <Card id="employer-performance" className="workspace-panel">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="eyebrow-label">YOUR COMPANY</p>
            <h2 className="mt-1 text-xl font-semibold tracking-tight">Job post performance</h2>
          </div>
          <p className="text-xs text-slate-500">Only you can see views for your own posts.</p>
        </div>
        {jobs.length ? (
          <div className="mt-4 divide-y divide-slate-200">
            {jobs.map((job) => (
              <Link
                key={job.id}
                href={`/jobs/${job.slug}`}
                className="flex flex-wrap items-center justify-between gap-3 py-4 transition hover:text-emerald-700"
              >
                <span>
                  <span className="block font-semibold">{job.title}</span>
                  <span className="mt-1 block text-xs text-slate-500">{job.location} · {job.status}</span>
                </span>
                <span className="flex gap-5 text-sm">
                  <span><strong>{job.views.toLocaleString()}</strong> <span className="text-slate-500">views</span></span>
                  <span><strong>{job.applications.length.toLocaleString()}</strong> <span className="text-slate-500">applicants</span></span>
                </span>
              </Link>
            ))}
          </div>
        ) : (
          <div className="workspace-empty-state mt-4">
            <span aria-hidden="true" className="grid h-11 w-11 place-items-center rounded-full bg-emerald-100 text-xl text-emerald-800">+</span>
            <h3 className="font-semibold">Your hiring story starts with one role</h3>
            <p className="max-w-md text-sm text-slate-500">Post a clear, detailed opportunity and follow its views and applicants here.</p>
            <Button href="#post-job" className="mt-1">Create your first role</Button>
          </div>
        )}
      </Card>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="workspace-panel">
          <p className="eyebrow-label">GROW YOUR TEAM</p>
          <h2 id="post-job" className="mt-1 text-lg font-semibold">Post a job</h2>
          <p className="mt-1 text-sm text-slate-500">New roles publish immediately. Use the salary currency you select below.</p>
          <form className="mt-4 space-y-4" action="/api/jobs/form" method="post">
            <fieldset className="dashboard-form-section grid gap-3 md:grid-cols-2">
              <legend>Role basics</legend>
              <div className="md:col-span-2"><Field name="title" label="Role / job title" required minLength={2} maxLength={160} /></div>
              <Field name="location" label="Location" defaultValue="Nairobi, KE" />
              <Field name="skills" label="Skills (comma separated)" />
            </fieldset>
            <fieldset className="dashboard-form-section grid gap-3 md:grid-cols-2">
              <legend>Compensation &amp; role details</legend>
              <Field name="salaryMin" label="Minimum salary" type="number" min={0} step={1} />
              <Field name="salaryMax" label="Maximum salary" type="number" min={0} step={1} />
              <p className="text-xs text-slate-500 md:col-span-2">Enter salary amounts in the selected currency, for example 200000 for KES 200,000.</p>
              <label className="block text-sm">
                <span className="text-slate-500">Salary currency</span>
                <select name="currency" defaultValue={user.currency} className="theme-input mt-1 w-full rounded-xl border px-3 py-2">
                  {JOB_CURRENCIES.map((currency) => <option key={currency}>{currency}</option>)}
                </select>
              </label>
              <label className="block text-sm">
                <span className="text-slate-500">Role type</span>
                <select name="jobType" defaultValue="full-time" className="theme-input mt-1 w-full rounded-xl border px-3 py-2">
                  {JOB_TYPES.map((type) => <option key={type} value={type}>{type.replaceAll("-", " ")}</option>)}
                </select>
              </label>
              <label className="block text-sm">
                <span className="text-slate-500">Work arrangement</span>
                <select name="remote" defaultValue="remote" className="theme-input mt-1 w-full rounded-xl border px-3 py-2">
                  {WORK_ARRANGEMENTS.map((arrangement) => <option key={arrangement} value={arrangement}>{arrangement}</option>)}
                </select>
              </label>
              <label className="block text-sm">
                <span className="text-slate-500">Experience level</span>
                <select name="experienceLevel" defaultValue="mid" className="theme-input mt-1 w-full rounded-xl border px-3 py-2">
                  {EXPERIENCE_LEVELS.map((level) => <option key={level} value={level}>{level}</option>)}
                </select>
              </label>
            </fieldset>
            <fieldset className="dashboard-form-section space-y-3">
              <legend>What the role offers</legend>
              <Field name="benefits" label="Benefits (comma separated)" />
              <Field name="descriptionMd" label="Description (at least 40 characters)" textarea required minLength={40} maxLength={20000} />
            </fieldset>
            <Button type="submit">Publish role</Button>
          </form>
        </Card>
        <Card id="bulk-upload" className="workspace-panel">
          <p className="eyebrow-label">POST AT SCALE</p>
          <h2 className="mt-1 text-lg font-semibold">Bulk upload (CSV)</h2>
          <p className="mt-2 text-sm text-slate-500">Columns: title,location,description,skills,salaryMin,salaryMax,currency,jobType,remote,experience,benefits. Quote fields containing commas.</p>
          <form className="mt-4 space-y-3" action="/api/jobs/bulk" method="post">
            <textarea name="csv" rows={8} required className="theme-input w-full rounded-xl border px-3 py-2 text-sm" placeholder="Paste the header row and job rows here..." />
            <details className="rounded-xl border border-slate-200 px-3 py-2 text-sm">
              <summary className="cursor-pointer font-semibold">View CSV example</summary>
              <pre className="mt-3 overflow-x-auto whitespace-pre-wrap text-xs text-slate-500"><code>{'title,location,description,skills,salaryMin,salaryMax,currency,jobType,remote,experience,benefits\nSupport Engineer,Nairobi,"Help customers troubleshoot technical issues and achieve successful outcomes.",SQL|Node,200000,320000,KES,full-time,hybrid,junior,Health cover|Annual leave'}</code></pre>
            </details>
            <Button type="submit">Validate and upload jobs</Button>
          </form>
        </Card>
      </div>
      <Card id="applicant-pipeline" className="workspace-panel">
        <p className="eyebrow-label">YOUR CANDIDATES</p>
        <h2 className="mt-1 text-lg font-semibold">Applicant pipeline</h2>
        <p className="mt-1 text-sm text-slate-500">Keep every candidate moving with a clear next step.</p>
        {applications.length ? (
          <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {APPLICATION_STAGES.map((stage) => (
              <div key={stage} className="pipeline-stage">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{stage.replaceAll("_", " ")}</p>
                <div className="mt-2 space-y-2">
                  {applications
                    .filter((item) => item.stage === stage)
                    .map((item) => (
                      <article key={item.id} className="pipeline-item text-sm">
                      <p className="flex items-center gap-1.5 font-medium">
                        <span>{item.seeker.name}</span>
                        {isSeekerVerified(item.seeker.seeker, item.seeker.kycStatus) ? <VerifiedBadge size="sm" /> : null}
                      </p>
                      <p className="text-xs text-slate-500">
                        {item.job.title} · match {Math.round(item.rankScore)}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        {parseJson<string[]>(item.seeker.seeker?.skills ?? "[]", []).join(", ")}
                      </p>
                      {item.coverLetter ? <p className="mt-2 whitespace-pre-wrap text-xs leading-5 text-slate-600">{item.coverLetter}</p> : null}
                      {(() => {
                        const answers = parseJson<{ whyMe?: unknown }>(item.answersJson, {});
                        const reasons = Array.isArray(answers.whyMe) ? answers.whyMe.filter((value): value is string => typeof value === "string") : [];
                        return reasons.length ? (
                          <div className="mt-2 rounded-lg bg-sky-50 p-2 text-xs text-slate-700">
                            <p className="font-semibold">Why they&apos;re a strong fit</p>
                            <ul className="mt-1 list-disc space-y-1 pl-4">{reasons.map((reason, index) => <li key={`${item.id}-${index}`}>{reason}</li>)}</ul>
                          </div>
                        ) : null;
                      })()}
                      {item.seeker.seeker?.resumeSummary ? (
                        <div className="mt-2 rounded-md bg-slate-900/70 p-2">
                          <p className="text-xs font-semibold text-slate-200">CV summary</p>
                          <p className="mt-1 whitespace-pre-line text-xs leading-5 text-slate-300">{item.seeker.seeker.resumeSummary}</p>
                        </div>
                      ) : null}
                      {item.seeker.seeker?.resumePath ? (
                        <a className="mt-2 inline-block text-xs font-medium text-sky-700 hover:underline" href={`/api/employer/applications/${item.id}/resume`}>Download original CV</a>
                      ) : null}
                      <RecruitmentTaskManager applicationId={item.id} tasks={item.recruitmentTasks} />
                      <form className="mt-3 border-t border-slate-200 pt-3" action="/api/applications/stage" method="post">
                        <input type="hidden" name="id" value={item.id} />
                        <label className="block text-xs">
                          <span className="text-slate-500">Recruitment stage</span>
                          <select name="stage" defaultValue={stage} className="theme-input mt-1 w-full rounded-lg border px-2 py-2">
                            {APPLICATION_STAGES.map((option) => <option key={option} value={option}>{option.replaceAll("_", " ")}</option>)}
                          </select>
                        </label>
                        <button className="mt-2 text-xs font-semibold text-sky-700">Update stage</button>
                      </form>
                      </article>
                    ))}
                  {applications.every((item) => item.stage !== stage) ? <p className="py-2 text-xs text-slate-500">No candidates in this stage yet.</p> : null}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="workspace-empty-state mt-4">
            <span aria-hidden="true" className="grid h-11 w-11 place-items-center rounded-full bg-sky-100 text-xl text-sky-800">◎</span>
            <h3 className="font-semibold">Your applicant pipeline is ready</h3>
            <p className="max-w-md text-sm text-slate-500">Candidates will appear here as soon as they apply to one of your roles.</p>
            <Button href={jobs.length ? "#employer-performance" : "#post-job"} className="mt-1">
              {jobs.length ? "Review your roles" : "Create your first role"}
            </Button>
          </div>
        )}
      </Card>
    </div>
  );
}

function WorkspaceStat({ label, value, detail }: { label: string; value: string; detail: string }) {
  return (
    <Card className="workspace-stat">
      <p className="text-sm font-medium text-slate-500">{label}</p>
      <p className="mt-2 text-2xl font-semibold tracking-tight tabular-nums">{value}</p>
      <p className="mt-1 text-xs text-slate-500">{detail}</p>
    </Card>
  );
}

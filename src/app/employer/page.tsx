import { redirect } from "next/navigation";
import { currentUser, isPlatformAdmin } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { Button, Card, Field } from "@/components/ui";
import { VerifiedBadge } from "@/components/verified-badge";
import { parseJson } from "@/lib/json";
import { isEmployerVerified } from "@/lib/verification";
import { awardFromProfile } from "@/lib/award";
import { SkillGraph } from "@/components/skill-graph";
import { TalentFilters } from "@/components/talent-filters";
import Link from "next/link";
import { APPLICATION_STAGES } from "@/lib/application-policy";
import { EXPERIENCE_LEVELS, JOB_CURRENCIES, JOB_TYPES, WORK_ARRANGEMENTS } from "@/lib/job-input";
import { RecruitmentTaskManager } from "@/components/recruitment-task-manager";
import { KycDocumentPanel } from "@/components/kyc-document-panel";
import { BusinessEmailPanel } from "@/components/business-email-panel";
import { VerifiedPortfolio } from "@/components/verified-portfolio";
import { ownedKycDocuments } from "@/lib/kyc-owner";
import { asEscrowStatus, asProjectStatus, escrowStatusLabel, formatProjectMoney, matchReason, matchingSkillNames, matchesVerifiedSkill, nextProjectAction, paystackIsConfigured, projectStatusLabel, savedTimeZone, similarCompletedCount, verifiedSkillGraph } from "@/lib/project-loop";

export const dynamic = "force-dynamic";

export default async function EmployerHome({
  searchParams,
}: {
  searchParams: Promise<{ jobError?: string; job?: string; jobsImported?: string; recruitmentError?: string; task?: string; kyc?: string; kycError?: string; skill?: string; sort?: string; awardError?: string }>;
}) {
  const query = await searchParams;
  const user = await currentUser();
  if (!user) redirect("/login");
  if (user.role === "admin" && !isPlatformAdmin(user)) redirect("/admin/departments");
  if (user.role !== "employer" && !isPlatformAdmin(user)) redirect("/seeker");
  const [jobs, kycDocuments, mailbox, employerProjects, portfolioItems] = await Promise.all([prisma.job.findMany({
    where: { employerId: user.id, deletedAt: null },
    include: { applications: { include: { seeker: { include: { seeker: true } }, recruitmentTasks: { orderBy: { createdAt: "desc" } } } } },
    orderBy: { createdAt: "desc" },
  }), user.role === "employer" ? prisma.kycDocument.findMany({
    where: ownedKycDocuments(user),
    select: { id: true, kind: true, filename: true, storagePath: true, status: true, createdAt: true },
    orderBy: { createdAt: "desc" },
  }) : Promise.resolve([]), user.role === "employer" ? prisma.raccoonMailbox.findFirst({
    where: { userId: user.id, kind: "raccoon" },
    select: { address: true },
  }) : Promise.resolve(null), prisma.project.findMany({
    where: { employerId: user.id },
    include: { escrow: { select: { status: true } }, _count: { select: { applications: true } } },
    orderBy: { createdAt: "desc" },
  }), prisma.portfolioItem.findMany({
    where: { verificationRevoked: false, seeker: { applications: { some: { job: { employerId: user.id } } } } },
    orderBy: { completedAt: "desc" },
  })]);
  const applicantIds = jobs.flatMap((job) => job.applications.map((item) => item.seekerId));
  const paidConnections = applicantIds.length
    ? await prisma.connection.findMany({
        where: { seekerId: { in: applicantIds }, paidAt: { not: null }, status: { in: ["active", "hired"] } },
        select: { seekerId: true, jobId: true },
      })
    : [];
  const portfolioBySeeker = new Map<string, typeof portfolioItems>();
  for (const item of portfolioItems) {
    const list = portfolioBySeeker.get(item.seekerId) ?? [];
    list.push(item);
    portfolioBySeeker.set(item.seekerId, list);
  }
  const applications = jobs.flatMap((job) => job.applications.map((application) => ({ ...application, job })));
  const zone = savedTimeZone(user.attributes);
  const paymentConfigured = paystackIsConfigured(process.env.PAYSTACK_SECRET_KEY);
  const liveJobs = jobs.filter((job) => job.status === "open").length;
  const totalViews = jobs.reduce((total, job) => total + job.views, 0);

  return (
    <div className="employer-workspace dashboard-page">
      <header className="workspace-hero flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="flex flex-wrap items-center gap-2 text-3xl font-semibold tracking-tight">
            Employer workspace
            {isEmployerVerified(user.kycStatus) ? (
              <VerifiedBadge variant="employer" label="Verified employer" />
            ) : null}
          </h1>
          <p className="mt-2 text-sm text-slate-500">
            {user.employer?.companyName} · Company check: {user.kycStatus === "verified" ? "verified automatically" : user.kycStatus}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button href="/projects/new" className="promise-cta">Post a project</Button>
          <Button href="#post-job" variant="ghost" className="promise-cta">Post a job</Button>
        </div>
      </header>
      <nav className="dashboard-section-nav" aria-label="Employer dashboard sections">
        <Link href="#employer-overview">Overview</Link>
        <Link href="#employer-performance">Job performance</Link>
        <Link href="#post-job">Post a job</Link>
        <Link href="#employer-projects">Projects</Link>
        <Link href="#bulk-upload">Bulk upload</Link>
        <Link href="#applicant-pipeline">Applicant pipeline</Link>
        {user.role === "employer" && <>
          <a download href="/api/reports/employer?format=xlsx">Download Excel report</a>
          <a download href="/api/reports/employer?format=pdf">Download PDF report</a>
        </>}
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
      {user.role === "employer" ? (
        <section className="dashboard-group" aria-labelledby="employer-company-title">
          <h2 id="employer-company-title" className="dashboard-group-title">Company</h2>
          <KycDocumentPanel role="employer" documents={kycDocuments} error={query.kycError} uploaded={query.kyc === "uploaded"} />
          <Card className="workspace-panel">
            <h2 className="text-lg font-semibold">Email for external use</h2>
            <p className="mt-1 text-sm text-slate-500">A Raccoon address for documents, and a one-time code for any email you need to verify.</p>
            <div className="mt-4"><BusinessEmailPanel mailbox={mailbox?.address ?? null} inboundConfigured={(process.env.INBOUND_EMAIL_SECRET || "").length >= 32} /></div>
          </Card>
        </section>
      ) : null}
      <section id="employer-projects" className="dashboard-group employer-projects-lead" aria-labelledby="employer-projects-title">
        <h2 id="employer-projects-title" className="dashboard-group-title">Projects</h2>
        <Card className="workspace-panel">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold">Project briefs</h2>
              <p className="mt-1 text-sm text-slate-500">Post deliverables, skills, a timeline, and a budget. Pay when you accept someone.</p>
            </div>
            <Button href="/projects/new" className="min-h-11 rounded-xl px-5">Post a project</Button>
          </div>
          {employerProjects.length ? (
            <div className="mt-4 divide-y divide-slate-200">
              {employerProjects.map((project) => (
                <Link key={project.id} href={project.acceptedSeekerId ? `/projects/${project.slug}/workspace` : `/projects/${project.slug}`} className="flex flex-wrap items-center justify-between gap-3 py-4">
                  <span>
                    <span className="block font-semibold">{project.title}</span>
                    <span className="mt-1 block text-xs text-slate-500">{projectStatusLabel(asProjectStatus(project.status))} · {formatProjectMoney(project.budgetMinor, project.currency)}{project.escrow ? ` · ${escrowStatusLabel(asEscrowStatus(project.escrow.status))}` : ""}</span>
                    <span className="mt-1 block text-xs text-slate-700">{nextProjectAction({
                      status: asProjectStatus(project.status),
                      viewer: "employer",
                      applied: false,
                      invitePending: false,
                      applicantCount: project._count.applications,
                      viewerMarked: project.employerCompletedAt !== null,
                      otherMarked: project.seekerCompletedAt !== null,
                      escrowStatus: project.escrow ? asEscrowStatus(project.escrow.status) : null,
                      paymentConfigured,
                    })}</span>
                  </span>
                  <span className="text-sm text-slate-500">{project._count.applications} applicants</span>
                </Link>
              ))}
            </div>
          ) : (
            <div className="empty-state mt-4">
              <h3>No active projects yet</h3>
              <p>Post deliverables, skills, a timeline, and a budget. Applicants and the next action show up here.</p>
              <Button href="/projects/new">Post a project</Button>
            </div>
          )}
        </Card>
      </section>
      <section className="dashboard-group" aria-labelledby="employer-roles-title">
      <h2 id="employer-roles-title" className="dashboard-group-title">Roles</h2>
      <Card id="employer-performance" className="workspace-panel">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">Job post performance</h2>
          </div>
          <p className="text-xs text-slate-500">Views are visible only to you.</p>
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
          <h2 id="post-job" className="text-lg font-semibold">Post a job</h2>
          <p className="mt-1 text-sm text-slate-500">New roles publish immediately in the salary currency you select.</p>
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
          <h2 className="text-lg font-semibold">Bulk upload (CSV)</h2>
          <p className="mt-2 text-sm text-slate-500">Columns: title, location, description, skills, salaryMin, salaryMax, currency, jobType, remote, experience, benefits. Quote fields that contain commas.</p>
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
      </section>
      <section className="dashboard-group" aria-labelledby="employer-applicants-title">
      <h2 id="employer-applicants-title" className="dashboard-group-title">Applicants</h2>
      <Card id="applicant-pipeline" className="workspace-panel">
        <h2 className="text-lg font-semibold">Applicant pipeline</h2>
        <p className="mt-1 text-sm text-slate-500">Move each candidate to the next stage. Hiring needs a sample project, a CV, three skill points, and a paid Direct Connect for that job.</p>
        {query.awardError ? <p role="alert" className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{query.awardError.slice(0, 300)}</p> : null}
        <div className="mt-3"><TalentFilters action="/employer" skill={query.skill} sort={query.sort} /></div>
        {applications.length ? (
          <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {APPLICATION_STAGES.map((stage) => (
              <div key={stage} className="pipeline-stage">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{stage.replaceAll("_", " ")}</p>
                <div className="mt-2 space-y-2">
                  {applications
                    .filter((item) => item.stage === stage)
                    .map((item) => {
                      const jobSkills = parseJson<string[]>(item.job.skills, []);
                      const seekerSkills = parseJson<string[]>(item.seeker.seeker?.skills ?? "[]", []);
                      const overlap = matchingSkillNames(jobSkills, seekerSkills);
                      const cards = portfolioBySeeker.get(item.seekerId) ?? [];
                      const verifiedWork = cards.map((entry) => ({ skills: parseJson<string[]>(entry.skills, []), completed: true, released: true, revoked: entry.verificationRevoked }));
                      const similar = similarCompletedCount(verifiedWork.map((entry) => entry.skills), overlap);
                      const paidForJob = paidConnections.some((row) => row.seekerId === item.seekerId && row.jobId === item.jobId);
                      const anyPaid = paidConnections.some((row) => row.seekerId === item.seekerId);
                      return { item, overlap, similar, reason: matchReason(overlap, similar), verifiedWork, graph: verifiedSkillGraph(verifiedWork), badge: awardFromProfile(item.seeker.seeker, anyPaid, item.seeker.kycStatus).allowed, award: awardFromProfile(item.seeker.seeker, paidForJob, item.seeker.kycStatus) };
                    })
                    .filter((entry) => matchesVerifiedSkill(entry.verifiedWork, query.skill ?? ""))
                    .sort((left, right) => {
                      if (query.sort === "projects") {
                        const count = right.verifiedWork.length - left.verifiedWork.length;
                        if (count !== 0) return count;
                      }
                      if (right.overlap.length !== left.overlap.length) return right.overlap.length - left.overlap.length;
                      if (right.similar !== left.similar) return right.similar - left.similar;
                      return right.item.createdAt.getTime() - left.item.createdAt.getTime();
                    })
                    .map(({ item, reason, graph, badge, award }) => (
                      <article key={item.id} className="pipeline-item text-sm">
                      <p className="flex items-center gap-1.5 font-medium">
                        <Link className="hover:text-emerald-800" href={`/talent/${item.seekerId}`}>{item.seeker.name}</Link>
                        {badge ? <VerifiedBadge size="sm" /> : null}
                      </p>
                      <p className="text-xs font-medium text-emerald-800">{reason}</p>
                      <p className="text-xs text-slate-500">
                        {item.job.title}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        Profile skills, not verified: {parseJson<string[]>(item.seeker.seeker?.skills ?? "[]", []).join(", ") || "none"}
                      </p>
                      {graph.length ? <SkillGraph skills={graph.slice(0, 4)} /> : null}
                      <VerifiedPortfolio items={portfolioBySeeker.get(item.seekerId) ?? []} timeZone={zone} empty="No verified projects yet." />
                      {!award.allowed ? <p className="mt-2 text-xs text-amber-900">{award.message}</p> : null}
                      {item.coverLetter ? <p className="mt-2 whitespace-pre-wrap text-xs leading-5 text-slate-600">{item.coverLetter}</p> : null}
                      {(() => {
                        const answers = parseJson<{ whyMe?: unknown }>(item.answersJson, {});
                        const reasons = Array.isArray(answers.whyMe) ? answers.whyMe.filter((value): value is string => typeof value === "string") : [];
                        return reasons.length ? (
                          <div className="inset-note mt-2 p-2 text-xs">
                            <p className="font-semibold">Why they&apos;re a strong fit</p>
                            <ul className="mt-1 list-disc space-y-1 pl-4">{reasons.map((reason, index) => <li key={`${item.id}-${index}`}>{reason}</li>)}</ul>
                          </div>
                        ) : null;
                      })()}
                      {item.seeker.seeker?.resumeSummary ? (
                        <div className="inset-note mt-2 p-2">
                          <p className="text-xs font-semibold">CV summary</p>
                          <p className="mt-1 whitespace-pre-line text-xs leading-5 text-[var(--secondary)]">{item.seeker.seeker.resumeSummary}</p>
                        </div>
                      ) : null}
                      {item.seeker.seeker?.resumePath ? (
                        <a className="quiet-link mt-2 inline-block text-xs" href={`/api/employer/applications/${item.id}/resume`}>Download original CV</a>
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
                        <button className="quiet-link mt-2 text-xs">Update stage</button>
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
      </section>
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

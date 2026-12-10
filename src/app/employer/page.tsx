import { redirect } from "next/navigation";
import { currentUser, isPlatformAdmin } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { ExcelExport } from "@/components/excel-export";
import { Button, Card, Field } from "@/components/ui";
import { VerifiedBadge } from "@/components/verified-badge";
import { parseJson } from "@/lib/json";
import { isEmployerVerified } from "@/lib/verification";
import { awardFromProfile } from "@/lib/award";
import { SkillGraph } from "@/components/skill-graph";
import { TalentFilters } from "@/components/talent-filters";
import Link from "next/link";
import { APPLICATION_STAGES } from "@/lib/application-policy";
import { EscrowBoard } from "@/components/escrow-board";
import { EscrowMoneyAccounts } from "@/components/escrow-rail-fields";
import { readEscrowMoney } from "@/lib/escrow-rails";
import { ResponseWindowField } from "@/components/response-window-field";
import { EXPERIENCE_LEVELS, experienceLabel, JOB_CURRENCIES, JOB_TYPES, roleTypeLabel, WORK_ARRANGEMENTS, workStyleLabel } from "@/lib/job-input";
import { RecruitmentTaskManager } from "@/components/recruitment-task-manager";
import { KycDocumentPanel } from "@/components/kyc-document-panel";
import { ProfilePhotos } from "@/components/profile-photos";
import { BusinessEmailPanel } from "@/components/business-email-panel";
import { ExampleApplicantList, ExampleJobCards, ExampleProjectCards } from "@/components/example-cards";
import { VerifiedPortfolio } from "@/components/verified-portfolio";
import { ownedKycDocuments } from "@/lib/kyc-owner";
import { asEscrowStatus, asProjectStatus, escrowStatusLabel, formatProjectMoney, matchReason, matchingSkillNames, matchesVerifiedSkill, nextProjectAction, paystackIsConfigured, projectStatusLabel, savedTimeZone, similarCompletedCount, verifiedSkillGraph } from "@/lib/project-loop";
import { RateUs } from "@/components/rate-us";
import { getContactEmails } from "@/lib/contacts";
import { ratingForUser } from "@/lib/platform-feedback";
import { XAnalytics } from "@/components/x-analytics";
import { activityChart, breakdownRows } from "@/lib/workspace-analytics";
import { canReadvertiseJob, canReadvertiseProject, jobIsListed } from "@/lib/listing-visibility";

export const dynamic = "force-dynamic";

export default async function EmployerHome({
  searchParams,
}: {
  searchParams: Promise<{ jobError?: string; job?: string; jobsImported?: string; recruitmentError?: string; task?: string; kyc?: string; kycError?: string; skill?: string; sort?: string; awardError?: string; money?: string; photo?: string; photoError?: string }>;
}) {
  const query = await searchParams;
  const user = await currentUser();
  if (!user) redirect("/login");
  if (user.role === "admin" && !isPlatformAdmin(user)) redirect("/admin/departments");
  if (user.role !== "employer" && !isPlatformAdmin(user)) redirect("/seeker");
  const contacts = getContactEmails();
  const [rating, jobs, kycDocuments, mailbox, employerProjects, portfolioItems] = await Promise.all([
    user.role === "employer" ? ratingForUser(user.id) : Promise.resolve(null),
    prisma.job.findMany({
    where: { employerId: user.id, deletedAt: null },
    orderBy: { createdAt: "desc" },
    include: {
      applications: {
        select: {
          id: true,
          seekerId: true,
          jobId: true,
          stage: true,
          createdAt: true,
          updatedAt: true,
          coverLetter: true,
          answersJson: true,
          seeker: {
            select: {
              name: true,
              kycStatus: true,
              seeker: { select: { skills: true, resumeSummary: true, resumePath: true, skillFitJson: true, projectsJson: true } },
            },
          },
          recruitmentTasks: { orderBy: { createdAt: "desc" } },
        },
      },
    },
  }), user.role === "employer" ? prisma.kycDocument.findMany({
    where: ownedKycDocuments(user),
    select: { id: true, kind: true, filename: true, storagePath: true, status: true, createdAt: true },
    orderBy: { createdAt: "desc" },
  }) : Promise.resolve([]), user.role === "employer" ? prisma.raccoonMailbox.findFirst({
    where: { userId: user.id, kind: "raccoon" },
    select: { address: true },
  }) : Promise.resolve(null), prisma.project.findMany({
    where: { employerId: user.id },
    include: { escrow: { select: { status: true, amountMinor: true, currency: true } }, _count: { select: { applications: true } } },
    orderBy: { createdAt: "desc" },
  }), prisma.portfolioItem.findMany({
    where: { verificationRevoked: false, seeker: { applications: { some: { job: { employerId: user.id } } } } },
    orderBy: { completedAt: "desc" },
    select: {
      id: true,
      seekerId: true,
      title: true,
      skills: true,
      outcomeSummary: true,
      deliverablesSummary: true,
      completedAt: true,
      verificationRevoked: true,
    },
  })]);
  const applicantIds = jobs.flatMap((job) => job.applications.map((item) => item.seekerId));
  const paidConnections = applicantIds.length
    ? await prisma.connection.findMany({
        where: { seekerId: { in: applicantIds }, paidAt: { not: null }, status: { in: ["held", "active", "hired"] } },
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
  function projectTone(status: string) {
    if (status === "completed") return "is-good";
    if (status === "cancelled") return "is-issue";
    return "is-pending";
  }
  function escrowTone(status: string) {
    if (status === "released") return "is-good";
    if (status === "failed") return "is-issue";
    return "is-pending";
  }
  function jobTone(status: string) {
    if (status === "open") return "is-good";
    if (status === "closed") return "is-neutral";
    return "is-pending";
  }
  const liveJobs = jobs.filter((job) => jobIsListed({ status: job.status, deletedAt: job.deletedAt, hired: job.applications.some((item) => item.stage === "hired") })).length;
  const totalViews = jobs.reduce((total, job) => total + job.views, 0);
  const activeProject = employerProjects.find((project) => project.status === "open" || project.status === "accepted" || project.status === "in_progress");
  const nextStep = activeProject
    ? {
        href: activeProject.acceptedSeekerId ? `/projects/${activeProject.slug}/workspace` : `/projects/${activeProject.slug}`,
        label: activeProject.status === "open" ? "Review this project" : "Open the workspace",
        detail: activeProject.title,
      }
    : applications.length
      ? { href: "#applicant-pipeline", label: "Review applicants", detail: `${applications.length.toLocaleString()} ${applications.length === 1 ? "person is" : "people are"} in the pipeline.` }
      : { href: "/projects/new", label: "Post a project", detail: "Deliverables, skills, timeline, and budget. You pay when the work is done." };
  const businessActivity = activityChart([
    { id: "applicants", label: "Applicants", dates: applications.map((item) => item.createdAt) },
    { id: "roles", label: "Roles posted", dates: jobs.map((item) => item.createdAt) },
    { id: "projects", label: "Projects posted", dates: employerProjects.map((item) => item.createdAt) },
    { id: "hires", label: "Hires", dates: applications.filter((item) => item.stage === "hired").map((item) => item.updatedAt) },
  ]);

  return (
    <div className="employer-workspace dashboard-page">
      <header className="workspace-hero">
        <p className="text-sm text-slate-500">
          Your business{user.employer?.companyName ? ` · ${user.employer.companyName}` : ""}
          {user.accountCode ? <span className="account-id">Account ID {user.accountCode}</span> : null}
        </p>
        <h1 className="mt-1 flex flex-wrap items-center gap-2 text-3xl font-semibold tracking-tight">
          {nextStep.label}
          {isEmployerVerified(user.kycStatus) ? <VerifiedBadge variant="employer" label="Verified business" /> : null}
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">{nextStep.detail}</p>
        <div className="dashboard-hero-actions">
          <Button href={nextStep.href}>{nextStep.label}</Button>
          {nextStep.href === "/projects/new" ? null : <Link className="quiet-link text-sm" href="/projects/new">Post a project</Link>}
          {nextStep.href === "#post-job" ? null : <Link className="quiet-link text-sm" href="#post-job">Post a job</Link>}
        </div>
      </header>
      <p id="employer-overview" className="dashboard-summary" aria-label="Hiring overview">
        <span><strong>{liveJobs.toLocaleString()}</strong> live roles</span>
        <span><strong>{applications.length.toLocaleString()}</strong> applicants</span>
        <span><strong>{employerProjects.length.toLocaleString()}</strong> projects</span>
        <span><strong>{totalViews.toLocaleString()}</strong> job views</span>
      </p>
      <nav className="dashboard-section-nav" aria-label="Business sections">
        <Link href="#employer-projects">Projects</Link>
        <Link href="#applicant-pipeline">Applicants</Link>
        <Link href="#post-job">Post a job</Link>
        <Link href="#employer-performance">Roles</Link>
        <Link href="#employer-analytics">Analytics</Link>
        {user.role === "employer" ? <ExcelExport scope="employer" /> : null}
        {user.role === "employer" ? <a download href="/api/reports/employer?format=pdf">PDF</a> : null}
      </nav>
      {query.money === "saved" ? <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">Escrow account saved.</p> : null}
      {query.money && query.money !== "saved" ? <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{query.money.slice(0, 180)}</p> : null}
      {user.role === "employer" ? <EscrowMoneyAccounts {...readEscrowMoney(user.attributes)} /> : null}
      <EscrowBoard
        title="Work escrow"
        note="Work pay stays here until you release it. Direct Connect fees are held separately."
        rows={employerProjects.flatMap((project) => project.escrow ? [{
          id: project.id,
          label: project.title,
          status: asEscrowStatus(project.escrow.status),
          amount: formatProjectMoney(project.escrow.amountMinor, project.escrow.currency),
          href: `/projects/${project.slug}`,
        }] : [])}
      />
      {query.jobError ? <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{query.jobError}</p> : null}
      {query.recruitmentError ? <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{query.recruitmentError}</p> : null}
      {query.task ? <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">Recruitment step updated successfully.</p> : null}
      {query.job === "posted" ? <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">Your job is live and accepting applications.</p> : null}
      {query.job === "readvertised" ? <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">A new public listing is open with the same details.</p> : null}
      {query.jobsImported ? <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{query.jobsImported} jobs imported and published.</p> : null}
      {user.role === "employer" ? (
        <section className="dashboard-group" aria-labelledby="employer-company-title">
          <h2 id="employer-company-title" className="dashboard-group-title">Company</h2>
          {user.employer ? <ProfilePhotos photoUrl={user.employer.photoUrl} coverUrl={user.employer.coverUrl} saved={query.photo === "saved"} error={query.photoError ?? null} /> : null}
          <KycDocumentPanel role="employer" documents={kycDocuments} error={query.kycError} uploaded={query.kyc === "uploaded"} />
          <Card className="workspace-panel">
            <h2 className="text-lg font-semibold">Email</h2>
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
              <p className="mt-1 text-sm text-slate-500">Pay when you accept someone.</p>
            </div>
            {nextStep.href === "/projects/new" ? null : <Link href="/projects/new" className="quiet-link text-sm">Post a project</Link>}
          </div>
          {employerProjects.length ? (
            <div className="scan-list">
              {employerProjects.map((project) => {
                const status = asProjectStatus(project.status);
                return (
                <div key={project.id} className="scan-row">
                <Link href={project.acceptedSeekerId ? `/projects/${project.slug}/workspace` : `/projects/${project.slug}`} className="contents">
                  <span className="scan-row-main">
                    <span className="scan-row-title">{project.title}</span>
                    <span className="scan-row-meta">{formatProjectMoney(project.budgetMinor, project.currency)} · {project._count.applications} applicants</span>
                    <span className="scan-row-next">{nextProjectAction({
                      status,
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
                  <span className="scan-row-badges">
                    <span className={`status-badge ${projectTone(status)}`}>{projectStatusLabel(status)}</span>
                    {project.escrow ? <span className={`status-badge ${escrowTone(asEscrowStatus(project.escrow.status))}`}>{escrowStatusLabel(asEscrowStatus(project.escrow.status))}</span> : null}
                  </span>
                </Link>
                {canReadvertiseProject(project) ? (
                  <form action="/api/projects/readvertise" method="post">
                    <input type="hidden" name="projectId" value={project.id} />
                    <button className="row-submit" type="submit">Advertise again</button>
                  </form>
                ) : null}
                </div>
                );
              })}
            </div>
          ) : (
            <div className="mt-4 grid gap-3">
              <ExampleProjectCards note="Example. No projects yet. A real brief shows the budget, skills, status, and next action." />
              {nextStep.href === "/projects/new" ? null : <Button href="/projects/new" className="w-full sm:w-auto">Post a project</Button>}
            </div>
          )}
        </Card>
      </section>
      <section className="dashboard-group" aria-labelledby="employer-roles-title">
      <section id="employer-analytics" className="dashboard-group dashboard-analytics" aria-labelledby="employer-analytics-title">
        <h2 id="employer-analytics-title" className="dashboard-group-title">Analytics</h2>
        <XAnalytics
          chartId="employer-analytics-chart"
          title="Hiring"
          points={businessActivity.points}
          metrics={[
            ...businessActivity.metrics,
            { id: "views", label: "Role views", value: totalViews, detail: "All-time views on your roles" },
            { id: "live", label: "Live roles", value: liveJobs, detail: "Roles currently open" },
          ]}
          panels={[
            { title: "Pipeline", rows: breakdownRows(applications.map((item) => item.stage), [...APPLICATION_STAGES]) },
            { title: "Projects", rows: breakdownRows(employerProjects.map((item) => item.status), ["open", "accepted", "in_progress", "completed", "cancelled"]) },
            { title: "Roles", rows: breakdownRows(jobs.map((item) => item.status), ["open", "closed", "draft"]) },
          ]}
        />
      </section>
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
              <div key={job.id} className="flex flex-wrap items-center justify-between gap-3 py-4">
              <Link
                href={`/jobs/${job.slug}`}
                className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-3 transition hover:text-emerald-700"
              >
                <span>
                  <span className="block font-semibold">{job.title}</span>
                  <span className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">{job.location} <span className={`status-badge ${jobTone(job.status)}`}>{job.status}</span></span>
                </span>
                <span className="flex gap-5 text-sm">
                  <span><strong>{job.views.toLocaleString()}</strong> <span className="text-slate-500">views</span></span>
                  <span><strong>{job.applications.length.toLocaleString()}</strong> <span className="text-slate-500">applicants</span></span>
                </span>
              </Link>
              {canReadvertiseJob({ status: job.status, deletedAt: job.deletedAt, hired: job.applications.some((item) => item.stage === "hired") }) ? (
                <form action="/api/jobs/readvertise" method="post">
                  <input type="hidden" name="jobId" value={job.id} />
                  <button className="row-submit" type="submit">Advertise again</button>
                </form>
              ) : null}
              </div>
            ))}
          </div>
        ) : (
          <div className="mt-4 grid gap-3">
            <ExampleJobCards note="Example. No roles yet. A live role shows views and applicants beside the title." />
            <Button href="#post-job" className="w-full sm:w-auto">Create your first role</Button>
          </div>
        )}
      </Card>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="workspace-panel">
          <h2 id="post-job" className="text-lg font-semibold">Post a job</h2>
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
                  {JOB_TYPES.map((type) => <option key={type} value={type}>{roleTypeLabel(type)}</option>)}
                </select>
              </label>
              <label className="block text-sm">
                <span className="text-slate-500">Work arrangement</span>
                <select name="remote" defaultValue="remote" className="theme-input mt-1 w-full rounded-xl border px-3 py-2">
                  {WORK_ARRANGEMENTS.map((arrangement) => <option key={arrangement} value={arrangement}>{workStyleLabel(arrangement)}</option>)}
                </select>
              </label>
              <label className="flex items-start gap-2 text-sm md:col-span-2">
                <input type="checkbox" name="openToFirstProject" value="yes" />
                <span>Open to a first verified project. Junior-friendly.</span>
              </label>
              <label className="block text-sm">
                <span className="text-slate-500">Experience level</span>
                <select name="experienceLevel" defaultValue="mid" className="theme-input mt-1 w-full rounded-xl border px-3 py-2">
                  {EXPERIENCE_LEVELS.map((level) => <option key={level} value={level}>{experienceLabel(level)}</option>)}
                </select>
              </label>
            </fieldset>
            <fieldset className="dashboard-form-section space-y-3">
              <legend>What the role offers</legend>
              <ResponseWindowField />
              <Field name="benefits" label="Benefits (comma separated)" />
              <Field name="descriptionMd" label="Description (at least 40 characters)" textarea required minLength={40} maxLength={20000} />
            </fieldset>
            <Button type="submit">Publish role</Button>
          </form>
        </Card>
        <Card id="bulk-upload" className="workspace-panel">
          <h2 className="text-lg font-semibold">Bulk upload (CSV)</h2>
          <p className="mt-2 text-sm text-slate-500">Columns: title, location, description, skills, salaryMin, salaryMax, currency, jobType, remote, experience, benefits, responsehours. Quote fields that contain commas. A missing reply window is saved as within 3 days.</p>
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
                        <button className="row-submit">Update stage</button>
                      </form>
                      </article>
                    ))}
                  {applications.every((item) => item.stage !== stage) ? <p className="py-2 text-xs text-slate-500">No candidates in this stage yet.</p> : null}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="mt-4 grid gap-3">
            <ExampleApplicantList />
            <Button href={jobs.length ? "#employer-performance" : "#post-job"} className="w-full sm:w-auto">
              {jobs.length ? "Review your roles" : "Create your first role"}
            </Button>
          </div>
        )}
      </Card>
      </section>
      {user.role === "employer" ? (
        <RateUs posted={rating !== null} stars={rating?.stars ?? null} serviceEmail={contacts.service} supportEmail={contacts.support} />
      ) : null}
    </div>
  );
}


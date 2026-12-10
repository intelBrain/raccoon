import { redirect } from "next/navigation";
import Link from "next/link";
import { currentUser, isPlatformAdmin } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { ExcelExport } from "@/components/excel-export";
import { Badge, Button, Card, Field } from "@/components/ui";
import { VerifiedBadge } from "@/components/verified-badge";
import { parseJson } from "@/lib/json";
import { hasSampleProject, hasSkillFit } from "@/lib/profile-policy";
import { isAccountVerified, refreshSeekerVerification } from "@/lib/verification";
import { ReviewSignal } from "@/components/review-signal";
import { SkillGraph } from "@/components/skill-graph";
import { APPLICATION_STAGES } from "@/lib/application-policy";
import { SeekerRecruitmentTasks } from "@/components/seeker-recruitment-tasks";
import { DocumentUploadForm } from "@/components/document-upload-form";
import { ProfilePhotos } from "@/components/profile-photos";
import { ExampleApplicationList, ExampleConnection, ExampleOutcomeCards, ExampleSavedBusiness } from "@/components/example-cards";
import { SuggestedProjects } from "@/components/suggested-projects";
import { VerifiedPortfolio } from "@/components/verified-portfolio";
import { asEscrowStatus, asProjectStatus, escrowStatusLabel, formatProjectMoney, nextProjectAction, paystackIsConfigured, projectStatusLabel, reviewAggregate, savedTimeZone, verifiedSkillGraph } from "@/lib/project-loop";
import { RateUs } from "@/components/rate-us";
import { CareerPath } from "@/components/career-path";
import { careerStageLabel, pathwayProgress } from "@/lib/pathways";
import { contextualNudge } from "@/lib/delivery";
import { getPathwaySettings } from "@/lib/pathways-store";
import { getContactEmails } from "@/lib/contacts";
import { ratingForUser } from "@/lib/platform-feedback";
import { alertLabel, parseAlertQuery } from "@/lib/job-watch";
import { letterPreview } from "@/lib/cover-letter";
import { EscrowBoard } from "@/components/escrow-board";
import { EscrowMoneyAccounts } from "@/components/escrow-rail-fields";
import { readEscrowMoney } from "@/lib/escrow-rails";
import { XAnalytics } from "@/components/x-analytics";
import { activityChart, breakdownRows } from "@/lib/workspace-analytics";
import { openJobWhere } from "@/lib/listing-visibility";

export const dynamic = "force-dynamic";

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

function applicationTone(stage: string) {
  if (stage === "rejected") return "is-issue";
  if (stage === "hired") return "is-good";
  return "is-pending";
}

function connectionTone(status: string) {
  if (status === "active" || status === "hired") return "is-good";
  return "is-pending";
}

export default async function SeekerHome({
  searchParams,
}: {
  searchParams: Promise<{
    cv?: string;
    cvError?: string;
    verification?: string;
    applied?: string;
    task?: string;
    taskError?: string;
    payment?: string;
    session_id?: string;
    kyc?: string;
    kycError?: string;
    profileError?: string;
    photo?: string;
    photoError?: string;
    skills?: string;
    saved?: string;
    fee?: string;
    error?: string;
    money?: string;
  }>;
}) {
  const query = await searchParams;
  const user = await currentUser();
  if (!user) redirect("/login");
  if (user.role === "admin" && !isPlatformAdmin(user)) redirect("/admin/departments");
  if (user.role !== "seeker" && !isPlatformAdmin(user)) redirect("/employer");
  const contacts = getContactEmails();
  const [rating, applications, connections, notes, wallet, stripePayment, verification, verifiedOwn, creditedCards, savedBusinesses, savedRoles, roleAlerts, coverLetters, successFees, reviewRows, projectApplications, teamSeats, pathways, firstJobRows] = await Promise.all([
    user.role === "seeker" ? ratingForUser(user.id) : Promise.resolve(null),
    prisma.application.findMany({
      where: { seekerId: user.id },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        stage: true,
        answersJson: true,
        createdAt: true,
        job: {
          select: {
            title: true,
            slug: true,
            employer: { select: { name: true, employer: { select: { companyName: true } } } },
          },
        },
        recruitmentTasks: {
          orderBy: { createdAt: "desc" },
          select: {
            id: true,
            kind: true,
            title: true,
            instructions: true,
            filename: true,
            responseText: true,
            responseFilename: true,
            status: true,
            score: true,
            feedback: true,
            dueAt: true,
            signedAt: true,
            signedName: true,
          },
        },
      },
    }),
    prisma.connection.findMany({
      where: { seekerId: user.id },
      select: {
        id: true,
        status: true,
        paidAt: true,
        feeMinor: true,
        currency: true,
        job: { select: { title: true } },
        employer: { select: { email: true } },
        project: { select: { title: true, slug: true } },
      },
    }),
    prisma.notification.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 8 }),
    prisma.wallet.findUnique({ where: { userId: user.id } }),
    query.payment === "success" && query.session_id
      ? prisma.payment.findFirst({
          where: {
            userId: user.id,
            provider: "stripe",
            providerRef: query.session_id,
          },
          select: { status: true },
        })
      : Promise.resolve(null),
    user.role === "seeker" ? refreshSeekerVerification(user.id) : Promise.resolve(null),
    prisma.portfolioItem.findMany({
      where: { seekerId: user.id },
      orderBy: { completedAt: "desc" },
      select: { id: true, title: true, skills: true, deliverablesSummary: true, outcomeSummary: true, teamLabel: true, verificationRevoked: true, completedAt: true },
    }),
    prisma.portfolioItem.findMany({
      where: { teamCredits: { some: { seekerId: user.id } }, NOT: { seekerId: user.id } },
      orderBy: { completedAt: "desc" },
      select: { id: true, title: true, skills: true, deliverablesSummary: true, outcomeSummary: true, teamLabel: true, verificationRevoked: true, completedAt: true },
    }),
    prisma.savedBusiness.findMany({
      where: { seekerId: user.id },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        employerId: true,
        employer: { select: { name: true, email: true, employer: { select: { companyName: true } } } },
      },
    }),
    prisma.savedJob.findMany({
      where: { userId: user.id, job: { deletedAt: null } },
      include: { job: { select: { id: true, slug: true, title: true, location: true, status: true } } },
      orderBy: { createdAt: "desc" },
    }),
    prisma.jobAlert.findMany({
      where: { userId: user.id },
      orderBy: { id: "desc" },
    }),
    prisma.coverLetterTemplate.findMany({
      where: { userId: user.id },
      orderBy: { name: "asc" },
    }),
    prisma.successFee.findMany({
      where: { seekerId: user.id, status: { not: "paid" } },
      orderBy: { createdAt: "desc" },
    }),
    prisma.projectReview.findMany({
      where: { subjectId: user.id, moderated: false, project: { status: "completed", escrow: { status: "released" } } },
      select: { outcomeQuality: true, communication: true, reliability: true },
    }),
    prisma.projectApplication.findMany({
      where: { seekerId: user.id },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        status: true,
        createdAt: true,
        project: {
          select: {
            id: true,
            acceptedSeekerId: true,
            status: true,
            slug: true,
            title: true,
            budgetMinor: true,
            currency: true,
            seekerCompletedAt: true,
            employerCompletedAt: true,
            escrow: { select: { status: true, amountMinor: true, currency: true } },
            employer: { select: { name: true, employer: { select: { companyName: true } } } },
          },
        },
      },
    }),
    prisma.projectTeamMember.findMany({
      where: { userId: user.id, status: { in: ["active", "invited"] } },
      include: { project: { select: { id: true, slug: true, title: true, status: true } } },
      orderBy: { createdAt: "desc" },
    }),
    getPathwaySettings(),
    prisma.job.findMany({
      where: {
        ...openJobWhere,
        OR: [{ openToFirstProject: true }, { experienceLevel: { in: ["intern", "junior"] } }],
      },
      select: { id: true, slug: true, title: true, experienceLevel: true },
      orderBy: { createdAt: "desc" },
      take: 3,
    }),
  ]);
  const verifiedProjects = [...verifiedOwn, ...creditedCards];
  const skills = parseJson<string[]>(user.seeker?.skills ?? "[]", []);
  const zone = savedTimeZone(user.attributes);
  const paymentConfigured = paystackIsConfigured(process.env.PAYSTACK_SECRET_KEY);
  const experience = parseJson<string[]>(user.seeker?.experienceJson ?? "[]", []);
  const education = parseJson<string[]>(user.seeker?.educationJson ?? "[]", []);
  const skillFit = parseJson<string[]>(user.seeker?.skillFitJson ?? "[]", []);
  const projects = parseJson<{ title: string; summary: string; link: string }[]>(user.seeker?.projectsJson ?? "[]", []);
  const sampleReady = projects.some((project) => hasSampleProject(project.title, project.summary));
  const verified = user.role === "seeker" ? Boolean(verification?.verified) : isAccountVerified(user);
  const paidConnect = connections.some((item) => item.paidAt && (item.status === "held" || item.status === "active" || item.status === "hired"));
  const publicProjects = verifiedProjects.filter((item) => !item.verificationRevoked);
  const stage = user.seeker?.careerStage ?? "professional";
  const guided = pathways.studentPath && (stage === "student" || stage === "early-career");
  const progress = pathwayProgress({
    projectsStarted: projectApplications.some((item) => item.project.acceptedSeekerId === user.id) || teamSeats.some((seat) => seat.status === "active") ? 1 : 0,
    verifiedCards: publicProjects.length,
  });
  const firstJobs = pathways.firstJobs && publicProjects.length >= 1 && publicProjects.length <= 2 ? firstJobRows : [];
  const skillGraph = verifiedSkillGraph(verifiedProjects.map((item) => ({ skills: parseJson<string[]>(item.skills, []), completed: true, released: true, revoked: item.verificationRevoked })));
  const reviewSignal = reviewAggregate(reviewRows.map((review) => ({ ...review, completed: true, released: true })));
  const recruitmentTasks = applications.flatMap((application) =>
    application.recruitmentTasks.map((task) => ({ ...task, jobTitle: application.job.title })),
  );
  const activeProject = projectApplications.find((item) => item.project.acceptedSeekerId === user.id && item.project.status !== "completed" && item.project.status !== "cancelled");
  const nudge = contextualNudge({
    pendingInviteHref: null,
    firstCardHref: publicProjects.length === 1 ? `/portfolio/${publicProjects[0]?.id}/ready` : null,
    verifiedCards: publicProjects.length,
  });
  const nextStep = skills.length === 0
    ? { href: "/seeker/skills", label: "Choose your skills", detail: "Pick up to 20. Businesses see them on your profile, and they match you to roles and projects." }
    : !sampleReady
    ? { href: "#seeker-profile", label: "Add a sample project", detail: "Name something you built and what it did." }
    : !hasSkillFit(skillFit)
        ? { href: "#seeker-profile", label: "Add three reasons", detail: "Three different results, each at least 12 characters." }
        : !paidConnect
          ? { href: "/jobs", label: "Open Direct Connect", detail: "Pay the Direct Connect fee before a role can be awarded. An identity document is not required." }
          : activeProject
            ? { href: `/projects/${activeProject.project.slug}/workspace`, label: "Open your project", detail: activeProject.project.title }
            : { href: "/projects", label: "Browse projects", detail: "Apply in one click. A verified card follows a completed, paid project." };
  const talentActivity = activityChart([
    { id: "applications", label: "Applications", dates: applications.map((item) => item.createdAt) },
    { id: "projects", label: "Project applications", dates: projectApplications.map((item) => item.createdAt) },
    { id: "connects", label: "Direct Connects", dates: connections.map((item) => item.paidAt) },
    { id: "saved", label: "Saved roles", dates: savedRoles.map((item) => item.createdAt) },
  ]);

  return (
    <div className="seeker-workspace dashboard-page">
      <header className="workspace-hero">
        <p className="text-sm text-slate-500">Your work{user.accountCode ? <span className="account-id">Account ID {user.accountCode}</span> : null}</p>
        <h1 className="mt-1 flex flex-wrap items-center gap-2 text-3xl font-semibold tracking-tight">
          <span>{nextStep.label}</span>
          {verified ? <VerifiedBadge /> : null}
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">{nextStep.detail}</p>
        <div className="dashboard-hero-actions">
          <Button href={nextStep.href}>{nextStep.label}</Button>
          <Link className="quiet-link text-sm" href="/projects">Projects</Link>
          <Link className="quiet-link text-sm" href="/jobs">Jobs</Link>
        </div>
      </header>
      <p id="seeker-overview" className="dashboard-summary" aria-label="Your job search overview">
        <span><strong>{applications.length.toLocaleString()}</strong> applications</span>
        <span><strong>{connections.filter((item) => item.status === "active").length.toLocaleString()}</strong> active Direct Connects</span>
        <span><strong>{user.seeker?.completeness ?? 0}%</strong> profile</span>
        <span><strong>{wallet?.balance ?? 0} {wallet?.currency ?? ""}</strong> wallet</span>
      </p>
      <nav className="dashboard-section-nav" aria-label="Work sections">
        <Link href="#seeker-escrow">Fees</Link>
        <Link href="#seeker-applications">Applications</Link>
        <Link href="#seeker-projects">Projects</Link>
        <Link href="#seeker-connections">Direct Connect</Link>
        <Link href="#seeker-skills">Skills</Link>
        <Link href="#seeker-fees">Fee history</Link>
        <Link href="#seeker-letters">Letters</Link>
        <Link href="#seeker-cv">CV</Link>
        <Link href="#seeker-profile">Profile</Link>
        <Link href="#seeker-analytics">Analytics</Link>
        <Link href="#seeker-inbox">Inbox</Link>
        {user.role === "seeker" ? <ExcelExport scope="seeker" /> : null}
        {user.role === "seeker" ? <a download href="/api/reports/seeker?format=pdf">PDF</a> : null}
      </nav>
      {user.role === "seeker" ? <EscrowMoneyAccounts {...readEscrowMoney(user.attributes)} /> : null}
      <section id="seeker-escrow" className="surface-card grid gap-3">
        <h2 className="text-lg font-semibold">Direct Connect fee</h2>
        {connections.some((item) => item.status === "awaiting_confirmation" || item.status === "awaiting_release") ? connections.filter((item) => item.status === "awaiting_confirmation" || item.status === "awaiting_release").map((item) => (
          <article key={item.id} className="grid gap-2">
            <p className="text-sm">{item.job?.title ?? item.project?.title ?? "Direct Connect"} · {(item.feeMinor / 100).toFixed(2)} {item.currency}</p>
            {item.status === "awaiting_confirmation" ? <p className="text-sm text-slate-600">Fee received. Waiting for the platform to confirm it.</p> : (
              <form action="/api/connections/release" method="post">
                <input type="hidden" name="connectionId" value={item.id} />
                <p className="mb-2 text-sm">Your application is ready. Release this fee to the platform account.</p>
                <button className="button-primary min-h-11 rounded-full px-4 text-sm" type="submit">Release to platform</button>
              </form>
            )}
          </article>
        )) : <p className="text-sm text-slate-600">No fee is waiting. After you pay, a platform admin confirms it and you release it into the platform account.</p>}
      </section>
      <EscrowBoard
        title="Work escrow"
        note="Project pay stays held until you deliver. Release a Direct Connect fee into the platform account when it clears."
        rows={projectApplications.flatMap((application) => application.project.escrow ? [{
          id: application.project.id,
          label: application.project.title,
          status: asEscrowStatus(application.project.escrow.status),
          amount: formatProjectMoney(application.project.escrow.amountMinor, application.project.escrow.currency),
          href: `/projects/${application.project.slug}`,
        }] : [])}
      />
      <section id="seeker-skills" className="surface-card grid gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">Featured skills</h2>
          <Link className="button-primary min-h-11 rounded-full px-4 text-sm" href="/seeker/skills">{skills.length ? "Edit skills" : "Choose skills"}</Link>
        </div>
        {query.skills === "saved" ? <p role="status" className="text-sm text-emerald-700">Skills saved. Businesses can see them on your profile.</p> : null}
        {skills.length ? (
          <ul className="skill-chip-list">
            {skills.map((skill) => <li key={skill}>{skill}</li>)}
          </ul>
        ) : <p className="text-sm text-slate-600">Choose up to 20 skills for your bio.</p>}
      </section>
      {query.applied ? <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">Application submitted. Follow each next step here.</p> : null}
      {query.payment === "mpesa-submitted" ? (
        <p role="status" className="rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-800">M-Pesa collection is no longer available. Pay the Direct Connect fee.</p>
      ) : null}
      {query.payment === "mpesa-confirmed" || query.payment === "paystack-confirmed" ? (
        <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">Your payment is confirmed and Direct Connect is active.</p>
      ) : null}
      {query.payment === "success" ? (
        stripePayment?.status === "succeeded"
          ? <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">Your card payment is confirmed and Direct Connect is active.</p>
          : <p role="status" className="rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-800">Stripe returned you to Raccoon. We&apos;re securely confirming your payment; refresh this page shortly if your connection has not appeared.</p>
      ) : null}
      {query.taskError ? <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{query.taskError}</p> : null}
      {query.task ? <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">Your recruitment step has been submitted.</p> : null}
      {query.saved === "1" ? <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">Business saved.</p> : null}
      {query.saved === "removed" ? <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">Saved business removed.</p> : null}
      {query.saved === "role-removed" ? <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">Saved role removed.</p> : null}
      {query.saved === "alert-removed" ? <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">Role alert removed.</p> : null}
      {query.saved === "letter" ? <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">Cover letter saved. Choose it when you apply.</p> : null}
      {query.saved === "letter-removed" ? <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">Cover letter removed.</p> : null}
      {query.saved === "letter-name" ? <p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">You already have a letter with that name.</p> : null}
      {query.saved === "letter-limit" ? <p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">You can keep up to 8 cover letters. Remove one to add another.</p> : null}
      {query.saved === "letter-invalid" ? <p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">Name the letter in 2 to 60 characters and write at least 20 characters.</p> : null}
      {query.saved === "letter-talent" ? <p role="status" className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700">Cover letters are available on talent accounts.</p> : null}
      {query.fee === "paid" ? <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">The 5% fee is paid.</p> : null}
      {query.fee === "unconfigured" ? <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">The 5% fee is due, and payment collection is not configured yet.</p> : null}
      {query.fee === "error" ? <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">The 5% fee could not be started.</p> : null}
      {query.fee === "held" ? <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">The Direct Connect fee is now in the platform account.</p> : null}
      {query.money === "saved" ? <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">Escrow account saved.</p> : null}
      {query.money && query.money !== "saved" ? <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{query.money.slice(0, 180)}</p> : null}
      {query.error ? <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{query.error.slice(0, 180)}</p> : null}
      <section id="seeker-projects" className="dashboard-group seeker-projects-lead" aria-labelledby="seeker-projects-title">
        <h2 id="seeker-projects-title" className="dashboard-group-title">Projects</h2>
        {nudge ? <p className="context-nudge"><Link className="quiet-link" href={nudge.href}>{nudge.text}</Link></p> : null}
        {guided ? <CareerPath stageLabel={careerStageLabel(stage)} steps={progress.steps} next={progress.next} /> : null}
        {teamSeats.length ? (
          <Card className="workspace-panel">
            <h2 className="text-lg font-semibold">Your teams</h2>
            <ul className="mt-3 grid gap-2">
              {teamSeats.map((seat) => (
                <li key={seat.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span>{seat.project.title}</span>
                  {seat.status === "invited" ? (
                    <form action={`/api/projects/${seat.project.slug}/team/accept`} method="post">
                      <button className="button-primary min-h-11 rounded-xl px-4 text-sm font-semibold" type="submit">Accept invitation</button>
                    </form>
                  ) : (
                    <Link className="quiet-link" href={`/projects/${seat.project.slug}/workspace`}>Open workspace</Link>
                  )}
                </li>
              ))}
            </ul>
          </Card>
        ) : null}
        <Card className="workspace-panel">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold">Verified portfolio</h2>
            </div>
            {publicProjects.length > 0 ? <Link href="/projects" className="quiet-link text-sm">Browse projects</Link> : null}
          </div>
          <VerifiedPortfolio items={publicProjects} timeZone={zone} limit={0} />
          {publicProjects.length === 0 ? (
            <div className="mt-4 grid gap-3">
              <ExampleOutcomeCards note={pathways.studentPath && (user.seeker?.careerStage === "student" || user.seeker?.careerStage === "early-career") ? "Complete your first project to earn a verified Outcome Card." : "A real card appears after both sides mark a project complete and Direct Connect confirms the charge."} />
              <Button href="/projects" className="w-full sm:w-auto">Browse projects</Button>
            </div>
          ) : null}
          {publicProjects.length !== verifiedProjects.length ? <p className="mt-3 text-sm text-slate-600">Some cards are hidden because verification was revoked. They are not counted in the skill graph.</p> : null}
          {firstJobs.length ? (
            <div className="mt-4 grid gap-2">
              <h3 className="text-base font-semibold">Roles open to a first verified project</h3>
              <Link className="quiet-link text-sm" href="/jobs?junior=1">See junior-friendly roles</Link>
              {firstJobs.map((job) => (
                <Link key={job.id} className="quiet-link text-sm" href={`/jobs/${job.slug}`}>{job.title}</Link>
              ))}
            </div>
          ) : null}
        </Card>
        {skillGraph.length || reviewSignal.count ? (
          <div className="dashboard-split">
            {skillGraph.length ? (
              <Card className="workspace-panel">
                <h3 className="text-base font-semibold">Verified skills</h3>
                <div className="mt-3"><SkillGraph skills={skillGraph} /></div>
              </Card>
            ) : null}
            {reviewSignal.count ? (
              <Card className="workspace-panel">
                <h3 className="text-base font-semibold">Reviews</h3>
                <div className="mt-3"><ReviewSignal {...reviewSignal} /></div>
              </Card>
            ) : null}
          </div>
        ) : null}
        <SuggestedProjects
          seekerSkills={skills}
          portfolioSkills={publicProjects.map((item) => parseJson<string[]>(item.skills, []))}
          stage={stage}
        />
        {projectApplications.length ? (
          <Card className="workspace-panel">
            <h3 className="text-base font-semibold">Your projects</h3>
            <ul className="scan-list">
              {projectApplications.map((application) => {
                const openWorkspace = application.project.acceptedSeekerId === user.id;
                const projectStatus = asProjectStatus(application.project.status);
                const next = nextProjectAction({
                  status: projectStatus,
                  viewer: "seeker",
                  applied: application.status !== "invited",
                  invitePending: application.status === "invited",
                  applicantCount: 0,
                  viewerMarked: application.project.seekerCompletedAt !== null,
                  otherMarked: application.project.employerCompletedAt !== null,
                  escrowStatus: application.project.escrow ? asEscrowStatus(application.project.escrow.status) : null,
                  paymentConfigured,
                });
                return (
                  <li key={application.id} className="scan-row">
                    <span className="scan-row-main">
                      <Link className="scan-row-title" href={openWorkspace ? `/projects/${application.project.slug}/workspace` : `/projects/${application.project.slug}`}>{application.project.title}</Link>
                      <span className="scan-row-meta">
                        {application.project.employer.employer?.companyName ?? application.project.employer.name} · {formatProjectMoney(application.project.budgetMinor, application.project.currency)}
                      </span>
                      <span className="scan-row-next">{next}</span>
                    </span>
                    <span className="scan-row-badges">
                      <span className={`status-badge ${projectTone(projectStatus)}`}>{projectStatusLabel(projectStatus)}</span>
                      {application.project.escrow ? <span className={`status-badge ${escrowTone(asEscrowStatus(application.project.escrow.status))}`}>{escrowStatusLabel(asEscrowStatus(application.project.escrow.status))}</span> : null}
                    </span>
                  </li>
                );
              })}
            </ul>
          </Card>
        ) : null}
      </section>
      <section className="dashboard-group" aria-labelledby="seeker-trust-title">
      <h2 id="seeker-trust-title" className="dashboard-group-title">Profile</h2>
      <Card id="seeker-profile-checklist" className="workspace-panel">
        <h2 className="text-lg font-semibold">Profile checklist</h2>
        <ul className="profile-checklist mt-4">
          {[
            ["Sample project", sampleReady],
            ["CV for jobs", Boolean(user.seeker?.resumePath)],
            ["Three reasons", hasSkillFit(skillFit)],
            ["Paid Direct Connect", paidConnect],
          ].map(([label, complete]) => (
            <li key={String(label)} className={complete ? "is-complete" : "is-open"}>
              <span aria-hidden="true">{complete ? "✓" : "○"}</span> {label}
            </li>
          ))}
          <li className="is-optional">Education · optional{education.length ? " · added" : ""}</li>
          <li className="is-optional">Experience · optional{experience.length ? " · added" : ""}</li>
        </ul>
      </Card>
      </section>
      <section className="dashboard-group" aria-labelledby="seeker-applications-title">
      <h2 id="seeker-applications-title" className="dashboard-group-title">Applications</h2>
      <Card id="seeker-fees" className="workspace-panel">
        <h2 className="text-lg font-semibold">Platform fee</h2>
        {successFees.length ? (
          <ul className="mt-3 space-y-2 text-sm">
            {successFees.map((fee) => (
              <li key={fee.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 px-3 py-3">
                <span>
                  <span className="font-medium">{fee.label}</span>
                  <span className="mt-1 block text-slate-500">
                    5% of {formatProjectMoney(fee.paidMinor, fee.currency)} · due {formatProjectMoney(fee.feeMinor, fee.currency)}
                  </span>
                </span>
                <form action="/api/fees/success" method="post">
                  <input type="hidden" name="feeId" value={fee.id} />
                  <button className="button-primary min-h-11 rounded-full px-4 text-sm">Pay 5%</button>
                </form>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-sm text-slate-500">No 5% fee is due.</p>
        )}
      </Card>
      <Card id="seeker-letters" className="workspace-panel">
        <h2 className="text-lg font-semibold">Cover letters</h2>
        {coverLetters.length ? (
          <ul className="mt-3 space-y-2 text-sm">
            {coverLetters.map((letter) => (
              <li key={letter.id} className="flex flex-wrap items-start justify-between gap-2 rounded-xl border border-slate-200 px-3 py-3">
                <span>
                  <span className="font-medium">{letter.name}</span>
                  <span className="mt-1 block text-slate-500">{letterPreview(letter.body)}</span>
                </span>
                <form action="/api/profile/cover-letters" method="post">
                  <input type="hidden" name="letterId" value={letter.id} />
                  <input type="hidden" name="remove" value="1" />
                  <button className="button-ghost min-h-11 rounded-full px-4 text-sm">Remove</button>
                </form>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-sm text-slate-500">No saved letters yet.</p>
        )}
        <form className="mt-4 grid gap-3" action="/api/profile/cover-letters" method="post">
          <Field name="name" label="Letter name" required minLength={2} maxLength={60} placeholder="Product design roles" />
          <Field name="body" label="Letter" textarea required minLength={20} maxLength={4000} placeholder="Why you are a fit, in your own words" />
          <Button type="submit" className="w-full sm:w-auto">Save letter</Button>
        </form>
      </Card>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card id="seeker-applications" className="workspace-panel lg:col-span-2">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold">Recruitment journey</h2>
            </div>
            <span className="status-badge is-neutral">{applications.length} total</span>
          </div>
          {applications.length ? (
            <div className="mt-4 space-y-4">
              {applications.map((application) => {
                const progressStages = APPLICATION_STAGES.filter((stage) => stage !== "rejected");
                const currentStage = progressStages.indexOf(application.stage as (typeof progressStages)[number]);
                return (
                  <article key={application.id} className="seeker-application">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <Link className="quiet-link font-semibold" href={`/jobs/${application.job.slug}`}>{application.job.title}</Link>
                        <p className="mt-1 text-sm text-slate-500">{application.job.employer.employer?.companyName ?? application.job.employer.name}</p>
                      </div>
                      <span className={`status-badge ${applicationTone(application.stage)}`}>{application.stage.replaceAll("_", " ")}</span>
                    </div>
                    <ol className="seeker-stage-track" aria-label={`Recruitment progress for ${application.job.title}`}>
                      {progressStages.map((stage, index) => {
                        const complete = currentStage >= 0 && index <= currentStage && application.stage !== "rejected";
                        const active = stage === application.stage;
                        return (
                          <li key={stage} className={complete ? "is-complete" : active ? "is-active" : ""}>
                            <span className="sr-only">{stage.replaceAll("_", " ")}{complete ? ", done" : active ? ", current" : ""}</span>
                          </li>
                        );
                      })}
                    </ol>
                    <p className="mt-2 text-sm text-slate-600">
                      {application.stage === "rejected"
                        ? "This application was not taken forward."
                        : `Current step: ${application.stage.replaceAll("_", " ")}. ${Math.max(currentStage + 1, 1)} of ${progressStages.length}.`}
                    </p>
                    {(() => {
                      const answers = parseJson<{ whyMe?: unknown }>(application.answersJson, {});
                      const reasons = Array.isArray(answers.whyMe) ? answers.whyMe.filter((value): value is string => typeof value === "string") : [];
                      return reasons.length ? (
                        <div className="mt-3 rounded-xl bg-slate-50 p-3 text-sm">
                          <p className="font-semibold">Your reasons for applying</p>
                          <ul className="mt-1 list-disc space-y-1 pl-5 text-slate-600">{reasons.map((reason, index) => <li key={`${application.id}-${index}`}>{reason}</li>)}</ul>
                        </div>
                      ) : null;
                    })()}
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="mt-4 grid gap-3">
              <ExampleApplicationList />
              <Button href="/jobs" className="w-full sm:w-auto">Explore open jobs</Button>
            </div>
          )}
        </Card>
        <Card id="seeker-saved-roles" className="workspace-panel">
          <h2 className="text-lg font-semibold">Saved roles</h2>
          {savedRoles.length ? (
            <ul className="mt-3 space-y-2 text-sm">
              {savedRoles.map((item) => (
                <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 px-3 py-3">
                  <span>
                    <Link className="font-medium" href={`/jobs/${item.job.slug}`}>{item.job.title}</Link>
                    <span className="mt-1 block text-slate-500">{item.job.location}{item.job.status === "open" ? "" : " · Closed"}</span>
                  </span>
                  <form action="/api/jobs/save" method="post">
                    <input type="hidden" name="jobId" value={item.jobId} />
                    <input type="hidden" name="remove" value="1" />
                    <button className="button-ghost min-h-11 rounded-full px-4 text-sm">Remove</button>
                  </form>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-sm text-slate-500">No saved roles yet. Open a role and choose Save this role.</p>
          )}
        </Card>
        <Card id="seeker-alerts" className="workspace-panel">
          <h2 className="text-lg font-semibold">Role alerts</h2>
          <p className="mt-1 text-sm text-slate-500">Up to 8. New matches are emailed.</p>
          {roleAlerts.length ? (
            <ul className="mt-3 space-y-2 text-sm">
              {roleAlerts.map((item) => {
                const query = parseAlertQuery(parseJson(item.queryJson, null));
                return (
                  <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 px-3 py-3">
                    <span className="font-medium">{query ? alertLabel(query) : "This alert could not be read"}</span>
                    <form action="/api/jobs/alerts" method="post">
                      <input type="hidden" name="alertId" value={item.id} />
                      <input type="hidden" name="remove" value="1" />
                      <button className="button-ghost min-h-11 rounded-full px-4 text-sm">Remove</button>
                    </form>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="mt-3 text-sm text-slate-500">No alerts yet. Search roles and choose Watch this search.</p>
          )}
          <Button href="/jobs" className="mt-4">Search roles</Button>
        </Card>
        <Card id="seeker-saved-businesses" className="workspace-panel">
          <h2 className="text-lg font-semibold">Saved businesses</h2>
          {savedBusinesses.length ? (
            <ul className="mt-3 space-y-2 text-sm">
              {savedBusinesses.map((item) => (
                <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 px-3 py-3">
                  <span className="font-medium">{item.employer.employer?.companyName ?? item.employer.name}</span>
                  <form action="/api/businesses/save" method="post">
                    <input type="hidden" name="employerId" value={item.employerId} />
                    <input type="hidden" name="remove" value="1" />
                    <button className="button-ghost min-h-11 rounded-full px-4 text-sm">Remove</button>
                  </form>
                </li>
              ))}
            </ul>
          ) : <ExampleSavedBusiness />}
        </Card>
        <Card id="seeker-connections" className="workspace-panel">
          <h2 className="text-lg font-semibold">Direct Connects</h2>
          <ul className="mt-3 space-y-2 text-sm">
            {connections.map((item) => (
              <li key={item.id} className="pipeline-item">
                <span className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium">{item.job?.title}</span>
                  <span className={`status-badge ${connectionTone(item.status)}`}>{item.status}</span>
                </span>
                {item.status === "active" ? (
                  <p className="mt-1 text-sm">{item.employer.email}</p>
                ) : (
                  <p className="mt-1 text-sm text-slate-500">Contact locked until payment clears</p>
                )}
              </li>
            ))}
            {connections.length === 0 ? <ExampleConnection /> : null}
          </ul>
        </Card>
      </div>
      <Card id="seeker-next-steps" className="workspace-panel">
        <h2 className="text-lg font-semibold">Interviews, assessments, and onboarding</h2>
        <SeekerRecruitmentTasks tasks={recruitmentTasks} />
      </Card>
      </section>
      <section className="dashboard-group" aria-labelledby="seeker-documents-title">
      <section id="seeker-analytics" className="dashboard-group dashboard-analytics" aria-labelledby="seeker-analytics-title">
        <h2 id="seeker-analytics-title" className="dashboard-group-title">Analytics</h2>
        <XAnalytics
          chartId="seeker-analytics-chart"
          title="Your year"
          points={talentActivity.points}
          metrics={[
            ...talentActivity.metrics,
            { id: "profile", label: "Profile", value: user.seeker?.completeness ?? 0, display: `${user.seeker?.completeness ?? 0}%`, detail: "Profile completeness" },
            { id: "fees", label: "Fees due", value: successFees.length, detail: "5% fees waiting for payment" },
          ]}
          panels={[
            { title: "Applications", rows: breakdownRows(applications.map((item) => item.stage), [...APPLICATION_STAGES]) },
            { title: "Projects", rows: breakdownRows(projectApplications.map((item) => item.project.status), ["open", "accepted", "in_progress", "completed", "cancelled"]) },
            { title: "Direct Connect", rows: breakdownRows(connections.map((item) => item.status)) },
          ]}
        />
      </section>
      <h2 id="seeker-documents-title" className="dashboard-group-title">Documents</h2>
      <Card id="seeker-cv" className="workspace-panel">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">Your CV</h2>
            <p className="mt-1 text-sm text-slate-500">
              PDF or DOCX up to 5 MB. A CV on file is one of the items needed before you can be awarded work.
            </p>
          </div>
          {user.seeker?.resumePath ? (
            <a className="quiet-link text-sm" href="/api/profile/seeker/resume">
              Download your original CV
            </a>
          ) : null}
        </div>
        {query.cvError ? (
          <p role="alert" className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700">{query.cvError}</p>
        ) : null}
        {query.cv === "uploaded-summary" ? (
          <p role="status" className="mt-3 rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
            CV uploaded successfully and the employer-facing summary was generated.
          </p>
        ) : null}
        {query.cv === "uploaded" ? (
          <p role="status" className="mt-3 rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
            CV uploaded successfully. You chose not to generate an optional AI summary.
          </p>
        ) : null}
        {query.cv === "uploaded-no-summary" ? (
          <p role="status" className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800">
            CV uploaded successfully. The optional AI summary could not be generated; your CV is still available to employers. You can try again after AI summaries are configured.
          </p>
        ) : null}
        {user.seeker?.resumeFilename ? (
          <p className="mt-3 text-sm text-slate-500">Current file: {user.seeker.resumeFilename}</p>
        ) : null}
        {user.seeker?.resumeSummary ? (
          <div className="mt-4 rounded-xl border border-slate-200 p-4">
            <h3 className="text-sm font-semibold">Employer-facing summary</h3>
            <p className="mt-2 whitespace-pre-line text-sm leading-6 text-slate-600">{user.seeker.resumeSummary}</p>
          </div>
        ) : null}
        <DocumentUploadForm
          action="/api/profile/seeker/resume"
          fieldName="resume"
          accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          maxBytes={5 * 1024 * 1024}
          extensions={[".pdf", ".docx"]}
          stored={Boolean(query.cv)}
        >
          <label className="flex items-start gap-2 text-sm leading-5 text-slate-500 sm:col-span-full">
            <input className="mt-1" type="checkbox" name="aiConsent" value="yes" />
            <span>
              I agree to send the extracted CV text to the configured AI service to create a summary visible to employers reviewing my applications.
              Employers can download the original CV only for applications to their own jobs.
            </span>
          </label>
        </DocumentUploadForm>
      </Card>
      {user.seeker ? <ProfilePhotos photoUrl={user.seeker.photoUrl} coverUrl={user.seeker.coverUrl} saved={query.photo === "saved"} error={query.photoError ?? null} /> : null}
      <Card id="seeker-profile" className="workspace-panel">
        <h2 className="text-lg font-semibold">Update profile</h2>
        {query.profileError === "salary" ? <p role="alert" className="mt-2 text-sm text-rose-700">Profile not saved. Enter a whole-number minimum salary, or leave it blank.</p> : null}
        {query.profileError === "skillfit" ? <p role="alert" className="mt-2 text-sm text-rose-700">Write three different skill points, each at least 12 characters.</p> : null}
        {query.profileError === "project" ? <p role="alert" className="mt-2 text-sm text-rose-700">A project needs a title, a short description of what you built, and an https link if you add one.</p> : null}
        {query.profileError === "origin" ? <p role="alert" className="mt-2 text-sm text-rose-700">Profile not saved. Submit the form from this page.</p> : null}
        <form className="mt-4 grid gap-3 md:grid-cols-2" action="/api/profile/seeker" method="post">
          {pathways.studentPath ? (
            <fieldset className="md:col-span-2 grid gap-2">
              <legend className="text-sm font-semibold">Where you are</legend>
              {[
                ["professional", "Working"],
                ["student", "Student"],
                ["early-career", "Early career / first job"],
              ].map(([value, label]) => (
                <label key={value} className="flex items-center gap-2 text-sm">
                  <input type="radio" name="careerStage" value={value} defaultChecked={stage === value} />
                  {label}
                </label>
              ))}
            </fieldset>
          ) : null}
          <Field name="headline" label="Headline" defaultValue={user.seeker?.headline ?? ""} />
          <Field name="skills" label="Skills (up to 20, comma separated)" defaultValue={skills.join(", ")} />
          {[0, 1, 2].map((index) => (
            <div key={index} className={index === 2 ? "md:col-span-2" : ""}>
              <Field name={`skillFit${index + 1}`} label={`Skill point ${index + 1}`} defaultValue={skillFit[index] ?? ""} maxLength={160} placeholder="One specific result this skill produced" />
            </div>
          ))}
          <Field name="projectTitle" label="Project" defaultValue={projects[0]?.title ?? ""} maxLength={80} placeholder="Name of something you built" />
          <Field name="projectLink" label="Project link (optional)" defaultValue={projects[0]?.link ?? ""} maxLength={300} placeholder="https://" />
          <div className="md:col-span-2">
            <Field name="projectSummary" label="What you built" textarea defaultValue={projects[0]?.summary ?? ""} maxLength={280} placeholder="The problem, your part, and the result" />
          </div>
          <Field name="salaryMin" label="Salary min (optional)" type="number" min={0} step={1} defaultValue={String(user.seeker?.salaryMin ?? "")} />
          <Field name="locations" label="Locations" defaultValue={parseJson<string[]>(user.seeker?.locations ?? "[]", []).join(", ")} />
          <Field name="experience" label="Work experience (optional)" textarea defaultValue={experience.join("\n")} />
          <Field name="education" label="Education (optional)" textarea defaultValue={education.join("\n")} />
          <div className="md:col-span-2">
            <Field name="bio" label="Bio (optional)" textarea defaultValue={user.seeker?.bio ?? ""} />
          </div>
          <Button type="submit">Save profile</Button>
        </form>
      </Card>
      </section>
      <Card id="seeker-inbox" className="workspace-panel">
        <h2 className="text-lg font-semibold">Inbox</h2>
        {notes.length ? (
          <ul className="mt-3 space-y-2 text-sm text-slate-700">
            {notes.map((note) => (
              <li key={note.id} className="rounded-xl border border-slate-200 p-3">
                <Badge>{note.channel}</Badge> {note.title} — {note.body}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 rounded-xl border border-dashed border-slate-300 p-4 text-sm text-slate-500">Recruitment updates, role alerts, and messages will appear here.</p>
        )}
      </Card>
      {user.role === "seeker" ? (
        <RateUs posted={rating !== null} stars={rating?.stars ?? null} serviceEmail={contacts.service} supportEmail={contacts.support} />
      ) : null}
    </div>
  );
}


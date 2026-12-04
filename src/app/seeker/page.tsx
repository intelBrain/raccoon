import { redirect } from "next/navigation";
import Link from "next/link";
import { currentUser, isPlatformAdmin } from "@/lib/auth";
import { prisma } from "@/lib/db";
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
import { KycDocumentPanel } from "@/components/kyc-document-panel";
import { SuggestedProjects } from "@/components/suggested-projects";
import { VerifiedPortfolio } from "@/components/verified-portfolio";
import { asEscrowStatus, asProjectStatus, escrowStatusLabel, formatProjectMoney, nextProjectAction, paystackIsConfigured, projectStatusLabel, reviewAggregate, savedTimeZone, verifiedSkillGraph } from "@/lib/project-loop";

export const dynamic = "force-dynamic";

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
    saved?: string;
  }>;
}) {
  const query = await searchParams;
  const user = await currentUser();
  if (!user) redirect("/login");
  if (user.role === "admin" && !isPlatformAdmin(user)) redirect("/admin/departments");
  if (user.role !== "seeker" && !isPlatformAdmin(user)) redirect("/employer");
  const [applications, connections, notes, wallet, stripePayment, kycDocuments] = await Promise.all([
    prisma.application.findMany({
      where: { seekerId: user.id },
      include: { job: { include: { employer: { include: { employer: true } } } }, recruitmentTasks: { orderBy: { createdAt: "desc" } } },
      orderBy: { createdAt: "desc" },
    }),
    prisma.connection.findMany({ where: { seekerId: user.id }, include: { job: true, employer: true } }),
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
    prisma.kycDocument.findMany({
      where: { ownerUserId: user.id },
      select: { id: true, kind: true, filename: true, storagePath: true, status: true, createdAt: true },
      orderBy: { createdAt: "desc" },
    }),
  ]);
  const verification = user.role === "seeker" ? await refreshSeekerVerification(user.id) : null;
  const [verifiedProjects, savedBusinesses, reviewRows, projectApplications] = await Promise.all([
    prisma.portfolioItem.findMany({ where: { seekerId: user.id }, orderBy: { completedAt: "desc" } }),
    prisma.savedBusiness.findMany({
      where: { seekerId: user.id },
      include: { employer: { include: { employer: true } } },
      orderBy: { createdAt: "desc" },
    }),
    prisma.projectReview.findMany({
      where: { subjectId: user.id, moderated: false, project: { status: "completed", escrow: { status: "released" } } },
      select: { outcomeQuality: true, communication: true, reliability: true },
    }),
    prisma.projectApplication.findMany({
      where: { seekerId: user.id },
      include: { project: { include: { escrow: { select: { status: true } }, employer: { include: { employer: true } } } } },
      orderBy: { createdAt: "desc" },
    }),
  ]);
  const skills = parseJson<string[]>(user.seeker?.skills ?? "[]", []);
  const zone = savedTimeZone(user.attributes);
  const paymentConfigured = paystackIsConfigured(process.env.PAYSTACK_SECRET_KEY);
  const experience = parseJson<string[]>(user.seeker?.experienceJson ?? "[]", []);
  const education = parseJson<string[]>(user.seeker?.educationJson ?? "[]", []);
  const skillFit = parseJson<string[]>(user.seeker?.skillFitJson ?? "[]", []);
  const projects = parseJson<{ title: string; summary: string; link: string }[]>(user.seeker?.projectsJson ?? "[]", []);
  const sampleReady = projects.some((project) => hasSampleProject(project.title, project.summary));
  const verified = user.role === "seeker" ? Boolean(verification?.verified) : isAccountVerified(user);
  const paidConnect = connections.some((item) => item.paidAt && (item.status === "active" || item.status === "hired"));
  const publicProjects = verifiedProjects.filter((item) => !item.verificationRevoked);
  const skillGraph = verifiedSkillGraph(verifiedProjects.map((item) => ({ skills: parseJson<string[]>(item.skills, []), completed: true, released: true, revoked: item.verificationRevoked })));
  const reviewSignal = reviewAggregate(reviewRows.map((review) => ({ ...review, completed: true, released: true })));
  const recruitmentTasks = applications.flatMap((application) =>
    application.recruitmentTasks.map((task) => ({ ...task, jobTitle: application.job.title })),
  );

  return (
    <div className="seeker-workspace dashboard-page">
      <header className="workspace-hero flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="flex flex-wrap items-center gap-2 text-3xl font-semibold tracking-tight">
            <span>Seeker workspace</span>
            {verified ? <VerifiedBadge /> : null}
          </h1>
          {!verified ? (
            <p className="mt-2 text-sm text-amber-800">
              Green checkmark: a sample project{sampleReady ? " ✓" : ""}, a CV{user.seeker?.resumePath ? " ✓" : ""}, three skill points{hasSkillFit(skillFit) ? " ✓" : ""}, and a paid Direct Connect{paidConnect ? " ✓" : ""}. An identity document is not required.
            </p>
          ) : null}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button href="/projects" className="promise-cta">Find projects</Button>
          <Button href="/jobs" variant="ghost" className="promise-cta">Find jobs</Button>
        </div>
      </header>
      <nav className="dashboard-section-nav" aria-label="Seeker dashboard sections">
        <Link href="#seeker-overview">Overview</Link>
        <Link href="#seeker-profile-checklist">Checklist</Link>
        <Link href="#seeker-applications">Applications</Link>
        <Link href="#seeker-projects">Projects</Link>
        <Link href="#seeker-connections">Direct Connect</Link>
        <Link href="#seeker-next-steps">Interviews &amp; onboarding</Link>
        <Link href="#seeker-cv">CV</Link>
        <Link href="#seeker-profile">Profile</Link>
        <Link href="#seeker-inbox">Inbox</Link>
        {user.role === "seeker" && <>
          <a download href="/api/reports/seeker?format=xlsx">Download Excel report</a>
          <a download href="/api/reports/seeker?format=pdf">Download PDF report</a>
        </>}
      </nav>
      <section id="seeker-overview" aria-label="Your job search overview" className="dashboard-metrics-grid grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <WorkspaceStat label="Applications" value={applications.length.toLocaleString()} detail="Across all roles" />
        <WorkspaceStat label="Direct connects" value={connections.length.toLocaleString()} detail={`${connections.filter((item) => item.status === "active").length} active`} />
        <WorkspaceStat label="Profile ready" value={`${user.seeker?.completeness ?? 0}%`} detail="Complete your profile to stand out" />
        <WorkspaceStat label="Wallet balance" value={`${wallet?.balance ?? 0} ${wallet?.currency ?? ""}`} detail="Available for direct connects" />
      </section>
      <section id="seeker-projects" className="dashboard-group seeker-projects-lead" aria-labelledby="seeker-projects-title">
        <h2 id="seeker-projects-title" className="dashboard-group-title">Projects</h2>
        <Card className="workspace-panel">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold">Verified portfolio</h2>
              <p className="mt-1 text-sm text-slate-500">Share a card after a project is completed and Paystack releases the payment. Employers see these cards when they review applicants.</p>
            </div>
            <Button href="/projects" variant="ghost">Find projects</Button>
          </div>
          <VerifiedPortfolio items={publicProjects} timeZone={zone} limit={0} />
          {publicProjects.length === 0 ? (
            <div className="empty-state mt-4">
              <h3>Your portfolio is ready to grow</h3>
              <p>A verified card appears after both sides mark a project complete and Paystack confirms the same charge. Apply to an open project to start.</p>
              <Button href="/projects">Browse projects</Button>
            </div>
          ) : null}
          {publicProjects.length !== verifiedProjects.length ? <p className="mt-3 text-sm text-slate-600">Some cards are hidden because verification was revoked. They are not counted in the skill graph.</p> : null}
          <h3 className="mt-4 text-base font-semibold">Verified skills</h3>
          <SkillGraph skills={skillGraph} />
          <h3 className="mt-4 text-base font-semibold">Reviews</h3>
          <ReviewSignal {...reviewSignal} />
          <SuggestedProjects
            seekerSkills={skills}
            portfolioSkills={publicProjects.map((item) => parseJson<string[]>(item.skills, []))}
          />
          {projectApplications.length ? (
            <ul className="mt-4 divide-y divide-slate-200">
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
                  <li key={application.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                    <span>
                      <Link className="font-semibold hover:text-emerald-800" href={openWorkspace ? `/projects/${application.project.slug}/workspace` : `/projects/${application.project.slug}`}>{application.project.title}</Link>
                      <span className="mt-1 block text-xs text-slate-500">
                        {application.project.employer.employer?.companyName ?? application.project.employer.name} · {projectStatusLabel(projectStatus)} · {formatProjectMoney(application.project.budgetMinor, application.project.currency)}{application.project.escrow ? ` · ${escrowStatusLabel(asEscrowStatus(application.project.escrow.status))}` : ""}
                      </span>
                      <span className="mt-1 block text-xs text-slate-700">{next}</span>
                    </span>
                  </li>
                );
              })}
            </ul>
          ) : null}
        </Card>
      </section>
      {query.applied ? <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">Application submitted. Follow each next step here.</p> : null}
      {query.payment === "mpesa-submitted" ? (
        <p role="status" className="rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-800">M-Pesa collection is no longer available. Pay the Direct Connect fee with Paystack.</p>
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
      <section className="dashboard-group" aria-labelledby="seeker-trust-title">
      <h2 id="seeker-trust-title" className="dashboard-group-title">Trust and profile</h2>
      <Card id="seeker-identity" className="workspace-panel">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">Identity documents</h2>
            <p className="mt-1 max-w-2xl text-sm text-slate-500">
              Optional. An identity document is not required to apply, to be awarded work, or to earn the green badge.
            </p>
          </div>
          <span className={`rounded-full px-3 py-1 text-xs font-semibold capitalize ${user.kycStatus === "verified" ? "bg-emerald-100 text-emerald-800" : user.kycStatus === "pending" ? "bg-amber-100 text-amber-800" : "bg-slate-100 text-slate-700"}`}>
            {user.kycStatus.replaceAll("_", " ")}
          </span>
        </div>
        <p className="mt-3 text-sm text-slate-600">Files already uploaded stay on the account. They do not decide whether you can be awarded a job or project.</p>
      </Card>
      <KycDocumentPanel
        role="seeker"
        documents={kycDocuments}
        error={query.kycError}
        uploaded={query.kyc === "uploaded"}
      />
      <Card id="seeker-profile-checklist" className="workspace-panel">
        <h2 className="text-lg font-semibold">Profile checklist</h2>
        <p className="mt-1 text-sm text-slate-500">A sample project, your CV, three skill points, and a paid Direct Connect. An identity document is not required. Education and work history are optional.</p>
        <ul className="profile-checklist mt-4">
          {[
            ["Sample project", sampleReady],
            ["CV", Boolean(user.seeker?.resumePath)],
            ["3 skill points", hasSkillFit(skillFit)],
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
      <div className="grid gap-4 lg:grid-cols-3">
        <Card id="seeker-applications" className="workspace-panel lg:col-span-2">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold">Recruitment journey</h2>
            </div>
            <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800">{applications.length} total</span>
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
                      <span className={`rounded-full px-3 py-1 text-xs font-semibold capitalize ${application.stage === "rejected" ? "bg-rose-100 text-rose-800" : "bg-emerald-50 text-emerald-800"}`}>{application.stage.replaceAll("_", " ")}</span>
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
            <div className="workspace-empty-state mt-4">
              <span aria-hidden="true" className="grid h-11 w-11 place-items-center rounded-full bg-emerald-100 text-xl text-emerald-800">↗</span>
              <h3 className="font-semibold">Your next opportunity starts here</h3>
              <p className="max-w-md text-sm text-slate-500">Browse verified roles, review the details, and your application progress will be tracked here.</p>
              <Button href="/jobs" className="mt-1">Explore open jobs</Button>
            </div>
          )}
        </Card>
        <Card id="seeker-saved-businesses" className="workspace-panel lg:col-span-3">
          <h2 className="text-lg font-semibold">Saved businesses</h2>
          <p className="mt-1 text-sm text-slate-500">Businesses you shortlisted.</p>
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
          ) : <p className="mt-3 text-sm text-slate-600">No saved businesses yet. Save one from a project or job.</p>}
        </Card>
        <Card id="seeker-connections" className="workspace-panel">
          <h2 className="text-lg font-semibold">Direct Connects</h2>
          <ul className="mt-3 space-y-2 text-sm">
            {connections.map((item) => (
              <li key={item.id} className="pipeline-item">
                {item.job?.title} · {item.status}
                {item.status === "active" ? (
                  <p className="text-teal-700">{item.employer.email}</p>
                ) : (
                  <p className="text-slate-500">Contact locked until payment clears</p>
                )}
              </li>
            ))}
            {connections.length === 0 ? <li className="rounded-xl border border-dashed border-slate-300 p-4 text-slate-500">Your employer connections will appear here.</li> : null}
          </ul>
        </Card>
      </div>
      <Card id="seeker-next-steps" className="workspace-panel">
        <h2 className="text-lg font-semibold">Interviews, assessments, and onboarding</h2>
        <p className="mt-1 text-sm text-slate-500">Review files, submit assessments, and complete sign-offs.</p>
        <SeekerRecruitmentTasks tasks={recruitmentTasks} />
      </Card>
      </section>
      <section className="dashboard-group" aria-labelledby="seeker-documents-title">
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
      <Card id="seeker-profile" className="workspace-panel">
        <h2 className="text-lg font-semibold">Update profile</h2>
        {query.profileError === "salary" ? <p role="alert" className="mt-2 text-sm text-rose-700">Profile not saved. Enter a whole-number minimum salary, or leave it blank.</p> : null}
        {query.profileError === "skillfit" ? <p role="alert" className="mt-2 text-sm text-rose-700">Write three different skill points, each at least 12 characters.</p> : null}
        {query.profileError === "project" ? <p role="alert" className="mt-2 text-sm text-rose-700">A project needs a title, a short description of what you built, and an https link if you add one.</p> : null}
        <form className="mt-4 grid gap-3 md:grid-cols-2" action="/api/profile/seeker" method="post">
          <Field name="headline" label="Headline" defaultValue={user.seeker?.headline ?? ""} />
          <Field name="skills" label="Skills (comma separated)" defaultValue={skills.join(", ")} />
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
          <p className="mt-3 rounded-xl border border-dashed border-slate-300 p-4 text-sm text-slate-500">Recruitment updates and messages will appear here.</p>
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

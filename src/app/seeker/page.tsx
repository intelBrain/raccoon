import { redirect } from "next/navigation";
import Link from "next/link";
import { currentUser, isPlatformAdmin } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { Badge, Button, Card, Field } from "@/components/ui";
import { VerifiedBadge } from "@/components/verified-badge";
import { parseJson } from "@/lib/json";
import { hasCompletedBio, isAccountVerified } from "@/lib/verification";
import { APPLICATION_STAGES } from "@/lib/application-policy";
import { SeekerRecruitmentTasks } from "@/components/seeker-recruitment-tasks";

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
  }>;
}) {
  const query = await searchParams;
  const user = await currentUser();
  if (!user) redirect("/login");
  if (user.role === "admin" && !isPlatformAdmin(user)) redirect("/admin/departments");
  if (user.role !== "seeker" && !isPlatformAdmin(user)) redirect("/employer");
  const [applications, connections, notes, wallet, stripePayment] = await Promise.all([
    prisma.application.findMany({
      where: { seekerId: user.id },
      include: { job: true, recruitmentTasks: { orderBy: { createdAt: "desc" } } },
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
  ]);
  const skills = parseJson<string[]>(user.seeker?.skills ?? "[]", []);
  const experience = parseJson<string[]>(user.seeker?.experienceJson ?? "[]", []);
  const education = parseJson<string[]>(user.seeker?.educationJson ?? "[]", []);
  const verified = isAccountVerified(user);
  const paidConnect = connections.some((item) => item.paidAt);
  const recruitmentTasks = applications.flatMap((application) =>
    application.recruitmentTasks.map((task) => ({ ...task, jobTitle: application.job.title })),
  );

  return (
    <div className="seeker-workspace space-y-6">
      <header className="workspace-hero flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow-label">YOUR NEXT CHAPTER</p>
          <h1 className="mt-2 flex flex-wrap items-center gap-2 text-3xl font-semibold tracking-tight">
            <span>Seeker workspace</span>
            {verified ? <VerifiedBadge /> : null}
          </h1>
          <p className="mt-2 text-sm text-slate-500">
            Track applications, keep your profile ready, and discover your next opportunity.
          </p>
          {!verified ? (
            <p className="mt-2 text-sm text-amber-700/90">
              Earn the green Raccoon Verified checkmark after Human Resources verifies your identity
              {user.kycStatus === "verified" ? " ✓" : ""} and paying to connect via Direct Connect
              {paidConnect ? " ✓" : ""}.
            </p>
          ) : null}
        </div>
        <Button href="/jobs" className="min-h-11 rounded-xl px-5">Find jobs</Button>
      </header>
      <nav className="dashboard-section-nav" aria-label="Seeker dashboard sections">
        <Link href="#seeker-overview">Overview</Link>
        <Link href="#seeker-applications">Applications</Link>
        <Link href="#seeker-connections">Direct Connect</Link>
        <Link href="#seeker-next-steps">Interviews &amp; onboarding</Link>
        <Link href="#seeker-cv">CV</Link>
        <Link href="#seeker-profile">Profile</Link>
        <Link href="#seeker-inbox">Inbox</Link>
      </nav>
      <section id="seeker-overview" aria-label="Your job search overview" className="dashboard-metrics-grid grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <WorkspaceStat label="Applications" value={applications.length.toLocaleString()} detail="Across all roles" />
        <WorkspaceStat label="Direct connects" value={connections.length.toLocaleString()} detail={`${connections.filter((item) => item.status === "active").length} active`} />
        <WorkspaceStat label="Profile ready" value={`${user.seeker?.completeness ?? 0}%`} detail="Complete your profile to stand out" />
        <WorkspaceStat label="Wallet balance" value={`${wallet?.balance ?? 0} ${wallet?.currency ?? ""}`} detail="Available for direct connects" />
      </section>
      {query.applied ? <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">Application submitted. Follow each next step here.</p> : null}
      {query.payment === "success" ? (
        stripePayment?.status === "succeeded"
          ? <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">Your card payment is confirmed and Direct Connect is active.</p>
          : <p role="status" className="rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-800">Stripe returned you to Raccoon. We&apos;re securely confirming your payment; refresh this page shortly if your connection has not appeared.</p>
      ) : null}
      {query.taskError ? <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{query.taskError}</p> : null}
      {query.task ? <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">Your recruitment step has been submitted.</p> : null}
      <Card id="seeker-profile-checklist" className="workspace-panel">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="eyebrow-label">ACCOUNT TRUST</p>
            <h2 className="mt-1 text-lg font-semibold">Identity review</h2>
            <p className="mt-1 max-w-2xl text-sm text-slate-500">
              Identity review is required before Direct Connect or applying. Human Resources reviews requests manually; Raccoon does not currently use an automated identity or liveness provider.
            </p>
          </div>
          <span className={`rounded-full px-3 py-1 text-xs font-semibold capitalize ${user.kycStatus === "verified" ? "bg-emerald-100 text-emerald-800" : user.kycStatus === "pending" ? "bg-amber-100 text-amber-800" : "bg-slate-100 text-slate-700"}`}>
            {user.kycStatus.replaceAll("_", " ")}
          </span>
        </div>
        {user.kycStatus === "pending" ? (
          <p className="mt-3 text-sm text-amber-800">Your request is waiting for Human Resources review. Keep your account contact details current.</p>
        ) : user.kycStatus === "verified" ? (
          <p className="mt-3 text-sm text-emerald-800">Identity review is complete. Your Direct Connect and application options are available.</p>
        ) : (
          <form className="mt-3" action="/api/profile/seeker/verification" method="post">
            <button className="button-primary min-h-10 rounded-xl px-4 text-sm font-semibold">Request identity review</button>
          </form>
        )}
      </Card>
      <Card className="workspace-panel">
        <p className="eyebrow-label">APPLICATION READY</p>
        <h2 className="mt-1 text-lg font-semibold">Profile checklist</h2>
        <p className="mt-1 text-sm text-slate-500">Build a complete profile before applying so employers can assess your experience and qualifications.</p>
        <ul className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
          {[
            ["Identity reviewed", user.kycStatus === "verified"],
            ["Profile bio", hasCompletedBio(user.seeker?.bio)],
            ["CV uploaded", Boolean(user.seeker?.resumePath)],
            ["Education", education.length > 0],
            ["Experience", experience.length > 0],
          ].map(([label, complete]) => (
            <li key={String(label)} className={`rounded-xl px-3 py-2 text-sm font-medium ${complete ? "bg-emerald-50 text-emerald-800" : "bg-amber-50 text-amber-800"}`}>
              <span aria-hidden="true">{complete ? "✓" : "○"}</span> {label}
            </li>
          ))}
        </ul>
      </Card>
      <div className="grid gap-4 lg:grid-cols-3">
        <Card id="seeker-applications" className="workspace-panel lg:col-span-2">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="eyebrow-label">YOUR PROGRESS</p>
              <h2 className="mt-1 text-lg font-semibold">Recruitment journey</h2>
            </div>
            <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800">{applications.length} total</span>
          </div>
          {applications.length ? (
            <div className="mt-4 space-y-4">
              {applications.map((application) => {
                const currentStage = APPLICATION_STAGES.indexOf(application.stage as (typeof APPLICATION_STAGES)[number]);
                return (
                  <article key={application.id} className="rounded-2xl border border-slate-200 bg-white p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Link className="font-semibold text-sky-800 hover:underline" href={`/jobs/${application.job.slug}`}>{application.job.title}</Link>
                      <span className="rounded-full bg-sky-50 px-3 py-1 text-xs font-semibold capitalize text-sky-800">{application.stage.replaceAll("_", " ")}</span>
                    </div>
                    <ol className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-5 2xl:grid-cols-10" aria-label={`Recruitment progress for ${application.job.title}`}>
                      {APPLICATION_STAGES.map((stage, index) => {
                        const complete = currentStage >= 0 && index <= currentStage && application.stage !== "rejected";
                        const active = stage === application.stage;
                        return (
                          <li key={stage} className={`rounded-lg px-2 py-2 text-center text-[0.65rem] font-semibold capitalize ${complete ? "bg-emerald-100 text-emerald-800" : active ? "bg-rose-100 text-rose-800" : "bg-slate-100 text-slate-500"}`}>
                            {stage.replaceAll("_", " ")}
                          </li>
                        );
                      })}
                    </ol>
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
        <Card id="seeker-connections" className="workspace-panel">
          <p className="eyebrow-label">MEET EMPLOYERS</p>
          <h2 className="mt-1 text-lg font-semibold">Direct Connects</h2>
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
        <p className="eyebrow-label">NEXT STEPS</p>
        <h2 className="mt-1 text-lg font-semibold">Interviews, assessments &amp; onboarding</h2>
        <p className="mt-1 text-sm text-slate-500">Review interview files, submit assessments and requested documents, and complete contract or code-of-conduct sign-offs.</p>
        <SeekerRecruitmentTasks tasks={recruitmentTasks} />
      </Card>
      <Card id="seeker-cv" className="workspace-panel">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-medium">Your CV</h2>
            <p className="mt-1 text-sm text-slate-500">
              Upload a PDF or DOCX up to 5 MB. OpenAI will process the extracted text only after you consent.
            </p>
          </div>
          {user.seeker?.resumePath ? (
            <a className="text-sm font-medium text-sky-700 hover:underline" href="/api/profile/seeker/resume">
              Download your original CV
            </a>
          ) : null}
        </div>
        {query.cvError ? (
          <p role="alert" className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700">{query.cvError}</p>
        ) : null}
        {query.cv === "uploaded" ? (
          <p role="status" className="mt-3 rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
            CV uploaded and employer summary generated.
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
        <form className="mt-4 space-y-3" action="/api/profile/seeker/resume" method="post" encType="multipart/form-data">
          <label className="block text-sm">
            <span className="text-slate-600">Choose CV (PDF or DOCX)</span>
            <input
              className="theme-input mt-1 block w-full rounded-xl border px-3 py-2 text-sm"
              type="file"
              name="resume"
              accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              required
            />
          </label>
          <label className="flex items-start gap-2 text-sm leading-5 text-slate-500">
            <input className="mt-1" type="checkbox" name="aiConsent" value="yes" required />
            <span>
              I agree to send the extracted CV text to OpenAI to create a summary visible to employers reviewing my applications.
              Employers can download the original CV only for applications to their own jobs.
            </span>
          </label>
          <Button type="submit">Upload CV and create summary</Button>
        </form>
      </Card>
      <Card id="seeker-profile" className="workspace-panel">
        <p className="eyebrow-label">MAKE A STRONG FIRST IMPRESSION</p>
        <h2 className="mt-1 text-lg font-semibold">Update profile</h2>
        <form className="mt-4 grid gap-3 md:grid-cols-2" action="/api/profile/seeker" method="post">
          <Field name="headline" label="Headline" defaultValue={user.seeker?.headline ?? ""} />
          <Field name="skills" label="Skills (comma separated)" defaultValue={skills.join(", ")} />
          <Field name="salaryMin" label="Salary min" defaultValue={String(user.seeker?.salaryMin ?? "")} />
          <Field name="locations" label="Locations" defaultValue={parseJson<string[]>(user.seeker?.locations ?? "[]", []).join(", ")} />
          <Field name="experience" label="Experience & achievements (one per line)" textarea defaultValue={experience.join("\n")} />
          <Field name="education" label="Education & certifications (one per line)" textarea defaultValue={education.join("\n")} />
          <div className="md:col-span-2">
            <Field name="bio" label="Bio" textarea defaultValue={user.seeker?.bio ?? ""} />
          </div>
          <Button type="submit">Save profile</Button>
        </form>
      </Card>
      <Card id="seeker-inbox" className="workspace-panel">
        <p className="eyebrow-label">STAY IN THE LOOP</p>
        <h2 className="mt-1 text-lg font-semibold">Inbox</h2>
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

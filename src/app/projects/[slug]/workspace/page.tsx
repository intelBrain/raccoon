import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { LocalizedTimestamp } from "@/components/localized-timestamp";
import { ProjectStage } from "@/components/project-stage";
import { currentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { parseJson } from "@/lib/json";
import { asEscrowStatus, asProjectStatus, milestoneStatusLabel, MILESTONE_STATUSES, nextProjectAction, paystackIsConfigured, savedTimeZone } from "@/lib/project-loop";
import { activeTeamMember, ensureProjectMilestones, syncProjectHold } from "@/lib/projects";
import { Badge, Button, Card } from "@/components/ui";
import { WorkspacePanels } from "@/components/workspace-panels";
import { ProjectMoney } from "@/components/project-money";
import { ProjectPaymentStatus } from "@/components/project-payment-status";
import { ExampleChat, ExampleFile, ExampleMilestones, ExampleOutcomeCards } from "@/components/example-cards";
import { VerifiedPortfolio } from "@/components/verified-portfolio";
import { EscrowRailFields } from "@/components/escrow-rail-fields";
import { destinationLabel, isEscrowRail, type EscrowDestination } from "@/lib/escrow-rails";

export const dynamic = "force-dynamic";

export default async function ProjectWorkspacePage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ error?: string; notice?: string; payment?: string; sent?: string; uploaded?: string; completed?: string; milestone?: string; reviewed?: string }>;
}) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const user = await currentUser();
  if (!user) redirect("/login");
  const existing = await prisma.project.findUnique({
    where: { slug },
    select: { id: true, employerId: true, acceptedSeekerId: true },
  });
  if (!existing) notFound();
  const party = user.id === existing.employerId || user.id === existing.acceptedSeekerId || await activeTeamMember(existing.id, user.id);
  if (!party) notFound();
  if (user.id === existing.employerId || user.id === existing.acceptedSeekerId) {
    await syncProjectHold(existing.id).catch((error: unknown) => {
      console.error("Project payment sync failed", error instanceof Error ? error.message : "unknown");
    });
    await ensureProjectMilestones(existing.id).catch((error: unknown) => {
      console.error("Project milestones were not added", error instanceof Error ? error.message : "unknown");
    });
  }
  const project = await prisma.project.findUnique({
    where: { slug },
    include: {
      employer: { select: { id: true, name: true } },
      acceptedSeeker: { include: { portfolioItems: { orderBy: { completedAt: "desc" } } } },
      escrow: true,
      portfolioItem: { select: { id: true, verificationRevoked: true, teamLabel: true } },
      teamMembers: { include: { user: { select: { id: true, name: true } } }, orderBy: { createdAt: "asc" } },
      disputes: { where: { status: "open" }, select: { id: true, reason: true }, take: 1 },
      messages: { orderBy: { createdAt: "asc" }, include: { author: { select: { id: true, name: true } } } },
      files: { orderBy: { createdAt: "asc" }, include: { uploadedBy: { select: { name: true } } } },
      milestones: { orderBy: { position: "asc" }, include: { updates: { orderBy: { createdAt: "desc" }, take: 1 } } },
      reviews: { where: { authorId: user.id }, select: { id: true } },
    },
  });
  if (!project) notFound();
  const status = asProjectStatus(project.status);
  const configured = paystackIsConfigured(process.env.PAYSTACK_SECRET_KEY);
  const escrowStatus = project.escrow ? asEscrowStatus(project.escrow.status) : null;
  const skills = parseJson<string[]>(project.skills, []);
  const openForWork = status === "accepted" || status === "in_progress";
  const viewerIsEmployer = user.id === project.employerId;
  const viewerIsLead = user.id === project.acceptedSeekerId;
  const debutHref = !viewerIsEmployer && status === "completed" && project.portfolioItem && !project.portfolioItem.verificationRevoked
    ? await (async () => {
        const [own, credited] = await Promise.all([
          prisma.portfolioItem.count({ where: { seekerId: user.id, verificationRevoked: false } }),
          prisma.teamOutcomeCredit.count({
            where: { seekerId: user.id, portfolioItem: { verificationRevoked: false, NOT: { seekerId: user.id } } },
          }),
        ]);
        return own + credited === 1 ? `/portfolio/${project.portfolioItem?.id}/ready` : null;
      })()
    : null;
  const inviteJobs = viewerIsEmployer && project.status === "completed"
    ? await prisma.job.findMany({
        where: { employerId: user.id, status: "open", deletedAt: null },
        select: { id: true, title: true },
        orderBy: { createdAt: "desc" },
        take: 8,
      })
    : [];
  const viewerMarked = viewerIsEmployer ? project.employerCompletedAt !== null : project.seekerCompletedAt !== null;
  const otherMarked = viewerIsEmployer ? project.seekerCompletedAt !== null : project.employerCompletedAt !== null;
  const zone = savedTimeZone(user.attributes);
  const payIsNext = viewerIsEmployer && (escrowStatus === "awaiting_payment" || escrowStatus === "failed") && status !== "cancelled" && status !== "completed";
  const sentRail = project.escrow ? parseJson<{ send?: EscrowDestination }>(project.escrow.metadataJson, {}).send : null;
  const sentLabel = sentRail && isEscrowRail(sentRail.rail) ? destinationLabel(sentRail) : null;
  const completeIsNext = openForWork && !viewerMarked && !payIsNext && !(status === "accepted" && escrowStatus !== "held" && escrowStatus !== "released");
  const actionText = nextProjectAction({
    status,
    viewer: viewerIsEmployer ? "employer" : "seeker",
    applied: true,
    invitePending: false,
    applicantCount: 1,
    viewerMarked,
    otherMarked,
    escrowStatus,
    paymentConfigured: configured,
  });
  const action = !viewerIsEmployer && !viewerIsLead && actionText.startsWith("Next: mark complete")
    ? "Next: the project lead marks this complete for the team."
    : actionText;
  const outcomeDefault = viewerIsEmployer ? project.employerOutcomeNote ?? "" : project.seekerOutcomeNote ?? "";

  if (!project.acceptedSeekerId || status === "open") {
    return (
      <Card className="grid gap-3">
        <h1 className="text-2xl font-semibold">Workspace</h1>
        <p className="text-sm text-slate-600">Accept a talent before opening the workspace.</p>
        <Link className="quiet-link text-sm" href={`/projects/${project.slug}`}>Back to the project</Link>
      </Card>
    );
  }

  return (
    <div className="project-workspace grid gap-4">
      <ProjectStage status={status} action={action} />
      <header className="grid gap-2">
        <h1 className="text-3xl font-semibold tracking-tight">{project.title}</h1>
        <p className="text-sm text-slate-600">{project.employer.name} and {project.acceptedSeeker?.name}</p>
        {project.deadlineAt ? (
          <p className="text-sm text-slate-600">
            Deadline <LocalizedTimestamp dateTime={project.deadlineAt.toISOString()} timeZone={zone} deadline />
          </p>
        ) : <p className="text-sm text-slate-600">{project.timeline}</p>}
      </header>
      {query.error ? <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{query.error.slice(0, 300)}</p> : null}
      {query.notice ? <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">{query.notice.slice(0, 300)}</p> : null}
      {query.payment === "unconfigured" ? <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">Payment is not configured. The talent has not been paid.</p> : null}
      {query.completed ? <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{project.escrow?.releaseSource === "administrator" ? "Released by an administrator." : "Both sides marked this complete and Direct Connect released the payment."}</p> : null}
      {query.sent ? <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">Message sent.</p> : null}
      {query.uploaded ? <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">File uploaded.</p> : null}
      {query.milestone ? <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">Milestone saved.</p> : null}
      {query.reviewed ? <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">Review saved.</p> : null}
      <Card className="workspace-primary grid gap-3">
        <h2 className="text-lg font-semibold">Completion</h2>
        <p className="text-sm text-[var(--secondary)]">
          {viewerIsLead || viewerIsEmployer
            ? <>{viewerMarked ? "You marked this complete." : "You have not marked this complete."} {otherMarked ? "The other side has marked it complete." : "The other side has not marked it complete."}</>
            : "The project lead marks this complete for the team."}
        </p>
        {(viewerIsEmployer || viewerIsLead) && openForWork ? (
          <form action={`/api/projects/${project.slug}/complete`} method="post" className="grid gap-2">
            <label className="grid gap-1 text-sm">
              <span className="text-[var(--muted)]">What was delivered? (optional)</span>
              <textarea name="outcome" maxLength={280} rows={3} defaultValue={outcomeDefault} className="theme-input w-full rounded-xl border px-3 py-2" />
            </label>
            <button className={`${completeIsNext ? "button-primary promise-cta" : "button-ghost"} w-full min-h-11 rounded-full px-4 text-sm sm:w-auto`}>
              {viewerMarked ? "Save outcome note" : "Mark complete"}
            </button>
          </form>
        ) : null}
        {status === "cancelled" ? <p className="text-sm text-amber-900">This project was cancelled. Pay was not released and no portfolio item was added.</p> : null}
        {viewerIsEmployer && status !== "completed" && status !== "cancelled" ? (
          <form action={`/api/projects/${project.slug}/cancel`} method="post">
            <button className="button-ghost min-h-11 w-full rounded-full px-4 text-sm sm:w-auto">Cancel project. This does not release pay.</button>
          </form>
        ) : null}
      </Card>
      <div className="workspace-columns">
        <div className="workspace-main grid gap-4">
          <Card className="grid gap-3">
            <h2 className="text-lg font-semibold">Payment</h2>
            <ProjectPaymentStatus
              amountMinor={project.escrow?.amountMinor ?? project.budgetMinor}
              currency={project.escrow?.currency ?? project.currency}
              status={escrowStatus}
              configured={configured}
              releaseSource={project.escrow?.releaseSource}
            />
            {project.teamSize > 1 ? (
              <p className="text-sm text-slate-600">
                {project.paymentSplit === "equal"
                  ? "The team agreed to share this payment equally. Direct Connect releases the held amount to the project lead to share."
                  : "The held payment is released to the team lead."}
              </p>
            ) : null}
            <p className="text-sm text-slate-600">The agreed wage is paid when the work is done. A business can pay 10% when accepting someone. That part is released once at least 30% of the milestones are done.</p>
            {project.escrow?.depositMinor ? (
              <p className="text-sm text-slate-600">
                10% (<ProjectMoney amountMinor={project.escrow.depositMinor} currency={project.escrow.currency} />) is {project.escrow.depositStatus === "released" ? "released" : project.escrow.depositStatus === "held" ? "held until 30% of the milestones are done" : project.escrow.depositStatus === "failed" ? "not confirmed" : "waiting for payment"}.
              </p>
            ) : null}
            {query.payment === "rail" ? <p role="status" className="text-sm text-emerald-800">Transfer recorded. A platform admin confirms it before the money is held.</p> : null}
            {sentLabel && escrowStatus === "awaiting_payment" ? <p className="text-sm text-slate-600">Sent from {sentLabel}. Waiting for the platform to confirm it.</p> : null}
            {payIsNext ? (
              <form action={`/api/projects/${project.slug}/pay`} method="post" className="grid gap-3">
                <EscrowRailFields legend="Send the wage from Skrill, PayPal, M-Pesa, or a bank account" />
                <button className="button-primary min-h-11 w-full rounded-xl px-4 text-sm font-semibold sm:w-auto" type="submit">Send to escrow</button>
              </form>
            ) : null}
            {payIsNext && configured ? (
              <form action={`/api/projects/${project.slug}/pay`} method="post">
                <button className="button-ghost min-h-11 w-full rounded-xl px-4 text-sm sm:w-auto" type="submit">Pay with Direct Connect</button>
              </form>
            ) : null}
          </Card>
          <Card className="grid gap-3">
            <h2 className="text-lg font-semibold">Work</h2>
            <p className="text-sm text-slate-600">{project.timeline}</p>
            <p className="whitespace-pre-wrap text-sm text-slate-700">{project.deliverables}</p>
            <div className="flex flex-wrap gap-2">{skills.map((skill) => <Badge key={skill}>{skill}</Badge>)}</div>
            {project.acceptedSeeker ? (
              project.acceptedSeeker.portfolioItems.some((item) => !item.verificationRevoked) ? (
                <VerifiedPortfolio items={project.acceptedSeeker.portfolioItems.filter((item) => !item.verificationRevoked)} timeZone={zone} />
              ) : (
                <ExampleOutcomeCards note="Example. This project has no released card yet." />
              )
            ) : null}
            {status === "completed" && project.portfolioItem && !project.portfolioItem.verificationRevoked ? <Button href={debutHref ?? `/portfolio/${project.portfolioItem.id}`} className="w-full sm:w-auto">{debutHref ? "See your Outcome Card" : "Open verified card"}</Button> : null}
            {viewerIsEmployer && status === "completed" && project.acceptedSeekerId ? (
              <Button href={`/projects/new?rehire=${project.acceptedSeekerId}&from=${project.slug}`} variant="ghost" className="w-full sm:w-auto">Invite again</Button>
            ) : null}
            {inviteJobs.length ? (
              <form action={`/api/projects/${project.slug}/invite-job`} method="post" className="flex flex-wrap items-end gap-2">
                <label className="grid gap-1 text-sm">
                  <span>Invite this talent to a role</span>
                  <select name="jobId" className="theme-input rounded-xl border px-3 py-2">
                    {inviteJobs.map((job) => <option key={job.id} value={job.id}>{job.title}</option>)}
                  </select>
                </label>
                <button className="button-ghost min-h-11 rounded-full px-4 text-sm" type="submit">Send invitation</button>
              </form>
            ) : null}
            {project.teamSize > 1 ? (
              <div className="grid gap-2">
                <h3 className="text-sm font-semibold">Team</h3>
                <ul className="grid gap-1 text-sm text-slate-700">
                  {project.teamMembers.map((member) => (
                    <li key={member.id}>{member.user.name} · {member.role === "leader" ? "Lead" : "Teammate"} · {member.status === "active" ? "In the workspace" : "Invited"}</li>
                  ))}
                </ul>
                {viewerIsLead && project.teamMembers.length < project.teamSize && status !== "completed" && status !== "cancelled" ? (
                  <form action={`/api/projects/${project.slug}/team`} method="post" className="flex flex-wrap items-end gap-2">
                    <label className="grid gap-1 text-sm">
                      <span>Teammate email</span>
                      <input name="email" type="email" required maxLength={160} className="theme-input rounded-xl border px-3 py-2" />
                    </label>
                    <button className="button-primary min-h-11 rounded-xl px-4 text-sm font-semibold" type="submit">Invite teammate</button>
                  </form>
                ) : null}
              </div>
            ) : null}
          </Card>
          {status === "completed" ? (
            <Card className="grid gap-3">
              <h2 className="text-lg font-semibold">Review</h2>
              {escrowStatus !== "released" ? <p className="text-sm text-slate-600">Reviews open after payment is released. This project is not paid.</p> : null}
              {escrowStatus === "released" && project.reviews.length > 0 ? <p className="text-sm text-slate-600">You already reviewed this project.</p> : null}
              {escrowStatus === "released" && project.reviews.length === 0 && (viewerIsEmployer || viewerIsLead) ? (
                <form action={`/api/projects/${project.slug}/reviews`} method="post" className="grid gap-3">
                  <p className="text-sm text-slate-600">Three scores, from 1 to 5. A short comment is optional. One review per person.</p>
                  {([
                    ["outcomeQuality", "Outcome quality"],
                    ["communication", "Communication"],
                    ["reliability", "Reliability"],
                  ] as const).map(([name, label]) => (
                    <label key={name} className="grid gap-1 text-sm">
                      <span className="text-slate-500">{label}</span>
                      <select name={name} required defaultValue="" className="theme-input min-h-11 w-full rounded-xl border px-3">
                        <option value="" disabled>Choose 1 to 5</option>
                        {[1, 2, 3, 4, 5].map((score) => <option key={score} value={score}>{score}</option>)}
                      </select>
                    </label>
                  ))}
                  <label className="grid gap-1 text-sm">
                    <span className="text-slate-500">Comment (optional)</span>
                    <textarea name="comment" maxLength={280} rows={3} className="theme-input w-full rounded-xl border px-3 py-2" />
                  </label>
                  <button className="button-primary min-h-11 w-full rounded-xl px-4 text-sm font-semibold sm:w-auto">Send review</button>
                </form>
              ) : null}
            </Card>
          ) : null}
        </div>
        <div className="workspace-side grid gap-4">
        <WorkspacePanels
          chat={
          <Card className="grid gap-3">
            <h2 className="text-lg font-semibold">Chat</h2>
            {project.messages.length === 0 ? <ExampleChat /> : null}
            <ul className="grid max-h-96 gap-3 overflow-y-auto">
              {project.messages.map((message) => (
                <li key={message.id} className="rounded-xl border px-3 py-2">
                  <p className="text-xs text-slate-500">{message.author.name} · <LocalizedTimestamp dateTime={message.createdAt.toISOString()} timeZone={zone} /></p>
                  <p className="mt-1 whitespace-pre-wrap break-words text-sm">{message.body}</p>
                </li>
              ))}
            </ul>
            {openForWork ? (
              <form action={`/api/projects/${project.slug}/messages`} method="post" className="grid gap-2">
                <label className="grid gap-1 text-sm">
                  <span className="text-slate-500">Message</span>
                  <textarea name="body" required maxLength={2000} rows={3} className="theme-input w-full rounded-xl border px-3 py-2" />
                </label>
                <button className="button-ghost min-h-11 w-full rounded-full px-4 text-sm sm:w-auto">Send</button>
              </form>
            ) : <p className="text-sm text-slate-600">New messages are closed.</p>}
          </Card>
          }
          files={
          <Card className="grid gap-3">
            <h2 className="text-lg font-semibold">Files</h2>
            <p className="text-xs text-slate-500">PDF, PNG, JPG, or DOCX. 10 MB maximum. Only people on this project can download them.</p>
            {project.files.length === 0 ? <ExampleFile /> : null}
            <ul className="grid gap-2">
              {project.files.map((file) => (
                <li key={file.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span className="min-w-0 break-words">{file.filename} <span className="text-slate-500">· {file.uploadedBy.name}</span></span>
                  <a className="quiet-link" href={`/api/projects/${project.slug}/files/${file.id}`}>Download</a>
                </li>
              ))}
            </ul>
            {openForWork ? (
              <form action={`/api/projects/${project.slug}/files`} method="post" encType="multipart/form-data" className="grid gap-2">
                <input name="file" type="file" required accept=".pdf,.png,.jpg,.jpeg,.docx,application/pdf,image/png,image/jpeg,application/vnd.openxmlformats-officedocument.wordprocessingml.document" className="text-sm" />
                <button className="button-ghost min-h-11 w-full rounded-full px-4 text-sm sm:w-auto">Upload file</button>
              </form>
            ) : null}
          </Card>
          }
          milestones={
          <Card className="grid gap-3">
            <h2 className="text-lg font-semibold">Milestones</h2>
            <p className="text-sm text-slate-600">Optional. Kickoff, First Delivery, and Final Delivery start when the project is in progress. They are not required to finish.</p>
            {project.milestones.length === 0 ? <ExampleMilestones /> : null}
            <ul className="grid gap-3">
              {project.milestones.map((milestone) => {
                const updated = milestone.updates[0]?.createdAt ?? milestone.updatedAt;
                return (
                  <li key={milestone.id} className="grid gap-2 rounded-xl border border-slate-200 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-medium">{milestone.title}</p>
                      <p className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <span className={`status-badge ${milestone.status === "done" ? "is-good" : milestone.status === "active" ? "is-pending" : "is-neutral"}`}>{milestoneStatusLabel(milestone.status)}</span>
                        <LocalizedTimestamp dateTime={updated.toISOString()} timeZone={zone} />
                      </p>
                    </div>
                    {viewerIsEmployer && status !== "cancelled" ? (
                      <form action={`/api/projects/${project.slug}/milestones`} method="post" className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_10rem_auto] sm:items-end">
                        <input type="hidden" name="milestoneId" value={milestone.id} />
                        <label className="grid gap-1 text-sm">
                          <span className="text-slate-500">Name</span>
                          <input name="title" required minLength={2} maxLength={80} defaultValue={milestone.title} className="theme-input min-h-11 w-full rounded-xl border px-3" />
                        </label>
                        <label className="grid gap-1 text-sm">
                          <span className="text-slate-500">Status</span>
                          <select name="status" defaultValue={milestone.status} className="theme-input min-h-11 w-full rounded-xl border px-3">
                            {MILESTONE_STATUSES.map((option) => <option key={option} value={option}>{milestoneStatusLabel(option)}</option>)}
                          </select>
                        </label>
                        <button className="button-ghost min-h-11 rounded-full px-4 text-sm">Save</button>
                      </form>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </Card>
          }
        />
        <Card className="grid gap-3">
          <h2 className="text-lg font-semibold">Dispute</h2>
          {project.disputes[0] ? <p className="text-sm"><span className="status-badge is-issue">Open</span> {project.disputes[0].reason}</p> : viewerIsEmployer || viewerIsLead ? (
            <form action={`/api/projects/${project.slug}/disputes`} method="post" className="grid gap-2">
              <label className="grid gap-1 text-sm">
                <span className="text-slate-500">Reason</span>
                <textarea name="reason" required minLength={8} maxLength={500} rows={3} className="theme-input w-full rounded-xl border px-3 py-2" />
              </label>
              <p className="text-xs text-slate-500">This opens a dispute for a platform administrator. It does not move the payment.</p>
              <button className="button-ghost min-h-11 w-full rounded-full px-4 text-sm sm:w-auto">Open dispute</button>
            </form>
          ) : <p className="text-sm text-slate-600">The project lead can open a dispute. It does not move the payment.</p>}
        </Card>
        </div>
      </div>
    </div>
  );
}

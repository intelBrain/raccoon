import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { LocalizedTimestamp } from "@/components/localized-timestamp";
import { ProjectStage } from "@/components/project-stage";
import { currentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { parseJson } from "@/lib/json";
import { asEscrowStatus, asProjectStatus, milestoneStatusLabel, MILESTONE_STATUSES, nextProjectAction, paystackIsConfigured, savedTimeZone } from "@/lib/project-loop";
import { ensureProjectMilestones, syncProjectHold } from "@/lib/projects";
import { Badge, Button, Card } from "@/components/ui";
import { WorkspacePanels } from "@/components/workspace-panels";
import { ProjectPaymentStatus } from "@/components/project-payment-status";
import { VerifiedPortfolio } from "@/components/verified-portfolio";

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
  const party = user.id === existing.employerId || user.id === existing.acceptedSeekerId;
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
      portfolioItem: { select: { id: true, verificationRevoked: true } },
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
  const viewerMarked = viewerIsEmployer ? project.employerCompletedAt !== null : project.seekerCompletedAt !== null;
  const otherMarked = viewerIsEmployer ? project.seekerCompletedAt !== null : project.employerCompletedAt !== null;
  const zone = savedTimeZone(user.attributes);
  const action = nextProjectAction({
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
    <div className="grid gap-4">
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
      {query.completed ? <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{project.escrow?.releaseSource === "administrator" ? "Released by an administrator." : "Both sides marked this complete and Paystack released the payment."}</p> : null}
      {query.sent ? <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">Message sent.</p> : null}
      {query.uploaded ? <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">File uploaded.</p> : null}
      {query.milestone ? <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">Milestone saved.</p> : null}
      {query.reviewed ? <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">Review saved.</p> : null}
      <Card className="workspace-primary grid gap-3">
        <h2 className="text-lg font-semibold">Completion</h2>
        <p className="text-sm text-[var(--secondary)]">
          {viewerMarked ? "You marked this complete." : "You have not marked this complete."}
          {" "}
          {otherMarked ? "The other side has marked it complete." : "The other side has not marked it complete."}
        </p>
        {openForWork ? (
          <form action={`/api/projects/${project.slug}/complete`} method="post" className="grid gap-2">
            <label className="grid gap-1 text-sm">
              <span className="text-[var(--muted)]">What was delivered? (optional)</span>
              <textarea name="outcome" maxLength={280} rows={3} defaultValue={outcomeDefault} className="theme-input w-full rounded-xl border px-3 py-2" />
            </label>
            <button className="button-primary promise-cta w-full sm:w-auto">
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
      <div className="grid gap-4">
        <div className="grid gap-4">
          <Card className="grid gap-3">
            <h2 className="text-lg font-semibold">Payment</h2>
            <ProjectPaymentStatus
              amountMinor={project.escrow?.amountMinor ?? project.budgetMinor}
              currency={project.escrow?.currency ?? project.currency}
              status={escrowStatus}
              configured={configured}
              releaseSource={project.escrow?.releaseSource}
            />
            {viewerIsEmployer && configured && (escrowStatus === "awaiting_payment" || escrowStatus === "failed") && status !== "cancelled" && status !== "completed" ? (
              <form action={`/api/projects/${project.slug}/pay`} method="post">
                <button className="button-primary min-h-11 w-full rounded-xl px-4 text-sm font-semibold sm:w-auto">Pay with Paystack</button>
              </form>
            ) : null}
          </Card>
          <Card className="grid gap-3">
            <h2 className="text-lg font-semibold">Work</h2>
            <p className="text-sm text-slate-600">{project.timeline}</p>
            <p className="whitespace-pre-wrap text-sm text-slate-700">{project.deliverables}</p>
            <div className="flex flex-wrap gap-2">{skills.map((skill) => <Badge key={skill}>{skill}</Badge>)}</div>
            {project.acceptedSeeker ? <VerifiedPortfolio items={project.acceptedSeeker.portfolioItems.filter((item) => !item.verificationRevoked)} timeZone={zone} empty="No verified projects yet." /> : null}
            {status === "completed" && project.portfolioItem && !project.portfolioItem.verificationRevoked ? <Button href={`/portfolio/${project.portfolioItem.id}`} className="w-full sm:w-auto">Open verified card</Button> : null}
            {viewerIsEmployer && status === "completed" && project.acceptedSeekerId ? (
              <Button href={`/projects/new?rehire=${project.acceptedSeekerId}&from=${project.slug}`} variant="ghost" className="w-full sm:w-auto">Invite again</Button>
            ) : null}
          </Card>
          {status === "completed" ? (
            <Card className="grid gap-3">
              <h2 className="text-lg font-semibold">Review</h2>
              {escrowStatus !== "released" ? <p className="text-sm text-slate-600">Reviews open after payment is released. This project is not paid.</p> : null}
              {escrowStatus === "released" && project.reviews.length > 0 ? <p className="text-sm text-slate-600">You already reviewed this project.</p> : null}
              {escrowStatus === "released" && project.reviews.length === 0 ? (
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
        <WorkspacePanels
          chat={
          <Card className="grid gap-3">
            <h2 className="text-lg font-semibold">Chat</h2>
            {project.messages.length === 0 ? <p className="text-sm text-slate-600">No messages yet.</p> : null}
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
                <button className="button-primary min-h-11 w-full rounded-xl px-4 text-sm font-semibold sm:w-auto">Send</button>
              </form>
            ) : <p className="text-sm text-slate-600">New messages are closed.</p>}
          </Card>
          }
          files={
          <Card className="grid gap-3">
            <h2 className="text-lg font-semibold">Files</h2>
            <p className="text-xs text-slate-500">PDF, PNG, JPG, or DOCX. 10 MB maximum. Only the two people on this project can download them.</p>
            {project.files.length === 0 ? <p className="text-sm text-slate-600">No files yet.</p> : null}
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
                <button className="button-primary min-h-11 w-full rounded-xl px-4 text-sm font-semibold sm:w-auto">Upload file</button>
              </form>
            ) : null}
          </Card>
          }
          milestones={
          <Card className="grid gap-3">
            <h2 className="text-lg font-semibold">Milestones</h2>
            <p className="text-sm text-slate-600">Optional. Kickoff, First Delivery, and Final Delivery start when the project is in progress. They are not required to finish.</p>
            {project.milestones.length === 0 ? <p className="text-sm text-slate-600">Milestones appear when this project is in progress.</p> : null}
            <ul className="grid gap-3">
              {project.milestones.map((milestone) => {
                const updated = milestone.updates[0]?.createdAt ?? milestone.updatedAt;
                return (
                  <li key={milestone.id} className="grid gap-2 rounded-xl border border-slate-200 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-medium">{milestone.title}</p>
                      <p className="text-xs text-slate-500">{milestoneStatusLabel(milestone.status)} · <LocalizedTimestamp dateTime={updated.toISOString()} timeZone={zone} /></p>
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
          {project.disputes[0] ? <p className="text-sm text-amber-950">A dispute is open: {project.disputes[0].reason}</p> : (
            <form action={`/api/projects/${project.slug}/disputes`} method="post" className="grid gap-2">
              <label className="grid gap-1 text-sm">
                <span className="text-slate-500">Reason</span>
                <textarea name="reason" required minLength={8} maxLength={500} rows={3} className="theme-input w-full rounded-xl border px-3 py-2" />
              </label>
              <p className="text-xs text-slate-500">This opens a dispute for a platform administrator. It does not move the payment.</p>
              <button className="button-ghost min-h-11 w-full rounded-full px-4 text-sm sm:w-auto">Open dispute</button>
            </form>
          )}
        </Card>
      </div>
    </div>
  );
}

import Link from "next/link";
import { notFound } from "next/navigation";
import { CopyLinkControl } from "@/components/portfolio-share";
import { LocalizedTimestamp } from "@/components/localized-timestamp";
import { ProjectMoney } from "@/components/project-money";
import { ProjectStage } from "@/components/project-stage";
import { ExampleApplicantList } from "@/components/example-cards";
import { SkillGraph } from "@/components/skill-graph";
import { TalentFilters } from "@/components/talent-filters";
import { currentUser } from "@/lib/auth";
import { awardFromProfile } from "@/lib/award";
import { getDirectConnectOffer } from "@/lib/direct-connect-fee";
import { directConnectSort } from "@/lib/matching";
import { readSubscriptionAccess } from "@/lib/subscription-store";
import { projectDirectConnectQuote } from "@/lib/direct-connect-fee-policy";
import { prisma } from "@/lib/db";
import { parseJson } from "@/lib/json";
import {
  asEscrowStatus,
  asProjectStatus,
  postedPayRange,
  projectDepositMinor,
  matchReason,
  matchingSkillNames,
  matchesVerifiedSkill,
  nextProjectAction,
  paystackIsConfigured,
  savedTimeZone,
  similarCompletedCount,
  verifiedSkillGraph,
} from "@/lib/project-loop";
import { Badge, Button, Card } from "@/components/ui";
import { VerifiedPortfolio } from "@/components/verified-portfolio";
import { responseWindowLabel } from "@/lib/response-window";
import { EscrowRailFields } from "@/components/escrow-rail-fields";

export const dynamic = "force-dynamic";

export default async function ProjectPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ error?: string; applied?: string; posted?: string; cancelled?: string; invited?: string; inviteAccepted?: string; skill?: string; sort?: string; payment?: string; notice?: string; saved?: string }>;
}) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const [project, user] = await Promise.all([
    prisma.project.findUnique({
      where: { slug },
      include: {
        employer: { select: { name: true, employer: { select: { companyName: true } } } },
        applications: {
          select: {
            id: true,
            seekerId: true,
            status: true,
            createdAt: true,
            quoteMinor: true,
            seeker: {
              select: {
                name: true,
                kycStatus: true,
                portfolioItems: {
                  orderBy: { completedAt: "desc" },
                  select: {
                    id: true,
                    title: true,
                    skills: true,
                    deliverablesSummary: true,
                    outcomeSummary: true,
                    teamLabel: true,
                    completedAt: true,
                    verificationRevoked: true,
                  },
                },
                seeker: { select: { headline: true, skills: true, resumePath: true, skillFitJson: true, projectsJson: true } },
              },
            },
          },
        },
        escrow: { select: { status: true } },
        portfolioItem: { select: { id: true, verificationRevoked: true } },
      },
    }),
    currentUser(),
  ]);
  if (!project) notFound();
  const skills = parseJson<string[]>(project.skills, []);
  const company = project.employer.employer?.companyName ?? project.employer.name;
  const isEmployer = user?.id === project.employerId;
  const mine = user ? project.applications.find((item) => item.seekerId === user.id) : undefined;
  const invited = mine?.status === "invited";
  const applied = Boolean(mine && !invited);
  const status = asProjectStatus(project.status);
  const zone = savedTimeZone(user?.attributes);
  const viewer = isEmployer ? "employer" : user?.role === "seeker" ? "seeker" : "visitor";
  const action = nextProjectAction({
    status,
    viewer,
    applied,
    invitePending: Boolean(invited),
    applicantCount: project.applications.length,
    viewerMarked: isEmployer ? project.employerCompletedAt !== null : project.seekerCompletedAt !== null,
    otherMarked: isEmployer ? project.seekerCompletedAt !== null : project.employerCompletedAt !== null,
    escrowStatus: project.escrow ? asEscrowStatus(project.escrow.status) : null,
    paymentConfigured: paystackIsConfigured(process.env.PAYSTACK_SECRET_KEY),
  });
  const applicantIds = project.applications.map((item) => item.seekerId);
  const [connectOffer, access, past, paidRows, feeConnection, savedBusiness] = await Promise.all([
    getDirectConnectOffer(),
    user?.role === "seeker" ? readSubscriptionAccess(user.id) : Promise.resolve(null),
    user && isEmployer && status === "open"
      ? prisma.project.findMany({
          where: {
            employerId: user.id,
            status: "completed",
            acceptedSeekerId: { not: null },
            escrow: { status: "released" },
            portfolioItem: { isNot: null },
          },
          select: { acceptedSeeker: { select: { id: true, name: true } } },
        })
      : Promise.resolve([]),
    isEmployer
      ? prisma.connection.findMany({
          where: {
            projectId: project.id,
            seekerId: { in: applicantIds },
            paidAt: { not: null },
            status: { in: ["held", "active", "hired"] },
          },
          select: { seekerId: true },
        })
      : Promise.resolve([]),
    user?.role === "seeker"
      ? prisma.connection.findFirst({
          where: {
            seekerId: user.id,
            projectId: project.id,
            status: { in: ["awaiting_confirmation", "awaiting_release", "held", "active", "hired"] },
          },
          orderBy: { createdAt: "desc" },
          select: { id: true, status: true },
        })
      : Promise.resolve(null),
    user?.role === "seeker"
      ? prisma.savedBusiness.findUnique({ where: { seekerId_employerId: { seekerId: user.id, employerId: project.employerId } }, select: { id: true } })
      : Promise.resolve(null),
  ]);
  const connectQuote = user?.role === "seeker" && connectOffer.enabled
    ? projectDirectConnectQuote(connectOffer.baseFeeMinor, project.budgetMinor, project.currency)
    : null;
  const invitedOrApplied = new Set(applicantIds);
  const talent = new Map<string, string>();
  for (const row of past) {
    const person = row.acceptedSeeker;
    if (!person || invitedOrApplied.has(person.id) || person.id === user?.id) continue;
    talent.set(person.id, person.name);
  }
  const paidIds = new Set(paidRows.map((row) => row.seekerId));
  const viewerPaid = feeConnection?.status === "held" || feeConnection?.status === "active" || feeConnection?.status === "hired";
  const viewerAward = user?.role === "seeker" ? awardFromProfile(user.seeker, viewerPaid || !connectOffer.enabled, user.kycStatus, { requireCv: false }) : null;
  const rankedApplicants = [...project.applications].map((application) => {
    const theirSkills = parseJson<string[]>(application.seeker.seeker?.skills ?? "[]", []);
    const overlap = matchingSkillNames(skills, theirSkills);
    const countedCards = application.seeker.portfolioItems.filter((item) => !item.verificationRevoked);
    const verified = countedCards.map((item) => parseJson<string[]>(item.skills, []));
    const similar = similarCompletedCount(verified, overlap);
    const verifiedWork = countedCards.map((item) => ({
      skills: parseJson<string[]>(item.skills, []),
      completed: true,
      released: true,
      revoked: item.verificationRevoked,
    }));
    const award = awardFromProfile(application.seeker.seeker, paidIds.has(application.seekerId) || !connectOffer.enabled, application.seeker.kycStatus, { requireCv: false });
    return { application, theirSkills, overlap, similar, reason: matchReason(overlap, similar), verifiedWork, award, graph: verifiedSkillGraph(verifiedWork) };
  }).filter((item) => matchesVerifiedSkill(item.verifiedWork, query.skill ?? "")).sort((left, right) => {
    if (connectOffer.enabled) {
      const paidOrder = directConnectSort(paidIds.has(left.application.seekerId), paidIds.has(right.application.seekerId));
      if (paidOrder !== 0) return paidOrder;
    }
    if (query.sort === "projects") {
      const count = right.verifiedWork.length - left.verifiedWork.length;
      if (count !== 0) return count;
    }
    if (right.overlap.length !== left.overlap.length) return right.overlap.length - left.overlap.length;
    if (right.similar !== left.similar) return right.similar - left.similar;
    return right.application.createdAt.getTime() - left.application.createdAt.getTime();
  });

  return (
    <div className="grid gap-4">
      <ProjectStage status={status} action={action} />
      <header className="grid gap-2">
        <h1 className="text-3xl font-semibold tracking-tight">{project.title}</h1>
        <p className="text-sm text-slate-600">{company}</p>
      </header>
      {query.error ? <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{query.error.slice(0, 300)}</p> : null}
      {query.posted ? <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">Posted. Share this project. Waiting for applicants.</p> : null}
      {query.applied ? <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">Application sent. Waiting for the business to accept someone.</p> : null}
      {query.invited ? <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">Invitation sent. They still need to accept it. You accept them and pay before the workspace opens.</p> : null}
      {query.inviteAccepted ? <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">Invitation accepted. Waiting for the business to accept you and pay.</p> : null}
      {query.cancelled ? <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">Project cancelled. Pay was not released and no portfolio item was added.</p> : null}
      {query.payment === "unconfigured" ? <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">Direct Connect payment is not configured. Nothing was marked paid.</p> : null}
      {query.notice ? <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{query.notice.slice(0, 300)}</p> : null}
      {query.saved ? <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">Business saved. It is listed on your dashboard.</p> : null}
      <Card className="grid gap-4">
        <div>
          <h2 className="text-sm font-semibold text-slate-500">Skills</h2>
          <div className="mt-2 flex flex-wrap gap-2">{skills.map((skill) => <Badge key={skill}>{skill}</Badge>)}</div>
        </div>
        <div className="grid gap-1 text-sm">
          <p><span className="font-semibold">Timeline.</span> {project.timeline}</p>
          {project.deadlineAt ? (
            <p>
              <span className="font-semibold">Deadline.</span>{" "}
              <LocalizedTimestamp dateTime={project.deadlineAt.toISOString()} timeZone={zone} deadline />
            </p>
          ) : null}
          {postedPayRange(project.budgetMinMinor, project.budgetMaxMinor) ? (
            <p>
              <span className="font-semibold">Pay range.</span>{" "}
              <ProjectMoney amountMinor={project.budgetMinMinor ?? 0} currency={project.currency} />
              {" – "}
              <ProjectMoney amountMinor={project.budgetMaxMinor ?? 0} currency={project.currency} />
              . Quote the total you want inside this range. The business pays that quoted amount.
            </p>
          ) : (
            <p><span className="font-semibold">Budget.</span> <ProjectMoney amountMinor={project.budgetMinor} currency={project.currency} /></p>
          )}
        </div>
        {user?.role === "seeker" && status === "open" && access?.required && !access.allow && !mine ? (
          <div className="grid gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3">
            <p className="text-sm text-amber-950">{access.reason}</p>
            <Button href="/pricing" className="w-full sm:w-auto">Choose a subscription</Button>
          </div>
        ) : null}
        {user?.role === "seeker" && status === "open" && access?.allow ? (
          <p className="text-sm text-emerald-800">{access.remaining.toLocaleString()} project {access.remaining === 1 ? "application remains" : "applications remain"} on the {access.planLabel} subscription.</p>
        ) : null}
        {user?.role === "seeker" && status === "open" && connectOffer.enabled ? (
          <div className="grid gap-2 rounded-xl border border-slate-200 p-3">
            <p className="text-sm text-slate-700">{access?.required ? "Optional. Paying puts this application first." : "Pay the fee. The platform confirms it, then you release it."}</p>
            {connectQuote ? (
              <ul className="text-sm text-slate-700">
                {connectQuote.lines.map((line) => (
                  <li key={line.label} className="flex justify-between gap-3">
                    <span>{line.label}</span>
                    <ProjectMoney amountMinor={line.amount} currency={connectQuote.currency} />
                  </li>
                ))}
                <li className="flex justify-between gap-3 font-semibold">
                  <span>Base fee</span>
                  <ProjectMoney amountMinor={connectQuote.totalMinor} currency={connectQuote.currency} />
                </li>
              </ul>
            ) : <p className="text-sm text-rose-800">This base fee cannot be collected. Check the project currency.</p>}
            {viewerAward && !viewerAward.allowed ? <p className="text-sm text-amber-900">{viewerAward.message}</p> : null}
            {viewerPaid ? <p className="text-sm text-emerald-800">Base fee is in the platform account.{responseWindowLabel(project.responseHours) ? ` The business replies ${responseWindowLabel(project.responseHours)?.toLowerCase()}.` : ""}</p> : feeConnection?.status === "awaiting_confirmation" ? <p className="text-sm text-amber-900">Fee received. Waiting for the platform to confirm it.</p> : feeConnection?.status === "awaiting_release" ? (
              <form action="/api/connections/release" method="post" className="grid gap-2">
                <input type="hidden" name="connectionId" value={feeConnection.id} />
                <p className="text-sm text-emerald-800">Your application is ready. Release the fee to the platform account.</p>
                <button className="button-primary min-h-11 w-full rounded-xl px-4 text-sm font-semibold sm:w-auto" type="submit">Release to platform</button>
              </form>
            ) : (
              <div className="grid gap-3">
                <form action={`/api/projects/${project.slug}/connect`} method="post" className="grid gap-3">
                  <EscrowRailFields legend="Send the fee from Skrill, PayPal, M-Pesa, or a bank account" />
                  <button className="button-primary min-h-11 w-full rounded-xl px-4 text-sm font-semibold sm:w-auto" type="submit">Send fee</button>
                </form>
                {paystackIsConfigured(process.env.PAYSTACK_SECRET_KEY) ? (
                  <form action={`/api/projects/${project.slug}/connect`} method="post">
                    <button className="button-ghost min-h-11 w-full rounded-xl px-4 text-sm sm:w-auto" type="submit">Pay with Direct Connect</button>
                  </form>
                ) : null}
              </div>
            )}
          </div>
        ) : null}
        {user?.role === "seeker" && status === "open" && invited && (viewerPaid || Boolean(access?.required) || !connectOffer.enabled) ? (
          <form action={`/api/projects/${project.slug}/invite/accept`} method="post" className="grid gap-3">
            {postedPayRange(project.budgetMinMinor, project.budgetMaxMinor) ? (
              <label className="block text-sm">
                <span className="text-slate-500">Preferred pay</span>
                <input name="quote" required inputMode="decimal" className="theme-input mt-1 w-full rounded-xl border px-3 py-2" />
              </label>
            ) : null}
            <button className="button-primary min-h-11 w-full rounded-xl px-4 text-sm font-semibold sm:w-auto">Accept invitation</button>
          </form>
        ) : null}
        {user?.role === "seeker" && status === "open" && !mine && ((access?.required && access.allow) || (!access?.required && (viewerPaid || !connectOffer.enabled))) ? (
          <form action={`/api/projects/${project.slug}/apply`} method="post" className="grid gap-3">
            {postedPayRange(project.budgetMinMinor, project.budgetMaxMinor) ? (
              <label className="block text-sm">
                <span className="text-slate-500">Preferred pay</span>
                <input name="quote" required inputMode="decimal" placeholder="Amount inside the range" className="theme-input mt-1 w-full rounded-xl border px-3 py-2" />
              </label>
            ) : null}
            <button className="button-primary min-h-11 w-full rounded-xl px-4 text-sm font-semibold sm:w-auto">Apply</button>
          </form>
        ) : null}
        {user?.role === "seeker" && applied && status === "open" ? <p className="text-sm text-slate-600">You applied. The business accepts one person, then pays.</p> : null}
        {user?.role === "seeker" ? (
          <form action="/api/businesses/save" method="post">
            <input type="hidden" name="employerId" value={project.employerId} />
            <input type="hidden" name="back" value={`/projects/${project.slug}`} />
            {savedBusiness ? <input type="hidden" name="remove" value="1" /> : null}
            <button className="button-ghost min-h-11 w-full rounded-full px-4 text-sm sm:w-auto">{savedBusiness ? "Remove saved business" : "Save this business"}</button>
          </form>
        ) : null}
        {!user && status === "open" ? <Button href="/login" className="w-full sm:w-auto">Apply</Button> : null}
        <div>
          <h2 className="text-sm font-semibold text-slate-500">Outcome</h2>
          <p className="mt-1 whitespace-pre-wrap text-sm text-slate-800">{project.deliverables}</p>
        </div>
      </Card>
      {isEmployer && status === "open" ? (
        <Card className="grid gap-3">
          <h2 className="text-lg font-semibold">Share this project</h2>
          <p className="text-sm text-slate-600">Waiting for applicants. Send this link to talent.</p>
          <CopyLinkControl path={`/projects/${project.slug}`} label="Share this project" />
        </Card>
      ) : null}
      {project.acceptedSeekerId && user && (isEmployer || user.id === project.acceptedSeekerId) ? (
        <Button href={`/projects/${project.slug}/workspace`} className="w-full sm:w-auto">Open workspace</Button>
      ) : null}
      {status === "completed" && project.portfolioItem && !project.portfolioItem.verificationRevoked ? (
        <Button href={`/portfolio/${project.portfolioItem.id}`} className="w-full sm:w-auto">Open verified card</Button>
      ) : null}
      {isEmployer && status === "completed" && project.acceptedSeekerId ? (
        <Button href={`/projects/new?rehire=${project.acceptedSeekerId}&from=${project.slug}`} variant="ghost" className="w-full sm:w-auto">Invite again</Button>
      ) : null}
      {isEmployer && status !== "completed" && status !== "cancelled" ? (
        <form action={`/api/projects/${project.slug}/cancel`} method="post">
          <button className="button-ghost min-h-11 w-full rounded-full px-4 text-sm sm:w-auto">Cancel project. This does not release pay.</button>
        </form>
      ) : null}
      {isEmployer ? (
        <Card className="grid gap-4">
          <h2 className="text-lg font-semibold">Applicants</h2>
          <TalentFilters action={`/projects/${project.slug}`} skill={query.skill} sort={query.sort} />
          {rankedApplicants.length === 0 ? (
            project.applications.length ? <p className="text-sm text-[var(--muted)]">No applicants match that verified skill.</p> : <ExampleApplicantList />
          ) : null}
          {rankedApplicants.map(({ application, theirSkills, reason, award, graph }) => {
            const accepted = project.acceptedSeekerId === application.seekerId;
            const waiting = application.status === "invited";
            return (
              <article key={application.id} className="grid gap-2 border-t border-slate-200 pt-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-semibold"><Link className="hover:text-emerald-800" href={`/talent/${application.seekerId}`}>{application.seeker.name}</Link></p>
                    <p className="text-sm text-slate-500">{application.seeker.seeker?.headline || "Talent"}</p>
                    <p className="text-xs font-medium text-emerald-800">{reason}</p>
                    {connectOffer.enabled && paidIds.has(application.seekerId) ? <p className="text-xs font-semibold text-emerald-900">Direct Connect · higher chance</p> : null}
                    {application.quoteMinor != null ? <p className="text-sm">Preferred pay <ProjectMoney amountMinor={application.quoteMinor} currency={project.currency} /></p> : null}
                  </div>
                  {status === "open" && !waiting && award.allowed ? (
                    <form action={`/api/projects/${project.slug}/accept`} method="post" className="grid gap-2">
                      <input type="hidden" name="seekerId" value={application.seekerId} />
                      {projectDepositMinor(application.quoteMinor ?? project.budgetMinor) > 0 ? (
                        <label className="flex items-start gap-2 text-sm">
                          <input type="checkbox" name="payDeposit" value="1" />
                          <span>Pay 10% of the agreed wage now (<ProjectMoney amountMinor={projectDepositMinor(application.quoteMinor ?? project.budgetMinor)} currency={project.currency} />). It is released when the project is 30% complete. The rest is paid when the work is done.</span>
                        </label>
                      ) : null}
                      <button className="button-primary min-h-11 rounded-xl px-4 text-sm font-semibold">Accept</button>
                    </form>
                  ) : status === "open" && !waiting ? (
                    <p className="text-sm text-amber-900">{award.message}</p>
                  ) : (
                    <p className="text-sm text-slate-600">{waiting ? "Invited. Waiting for them to accept." : accepted ? "Accepted" : "Not selected"}</p>
                  )}
                </div>
                {theirSkills.length ? <p className="text-xs text-slate-600">Profile skills, not verified: {theirSkills.join(", ")}</p> : null}
                {graph.length ? <SkillGraph skills={graph.slice(0, 4)} /> : <p className="text-xs text-slate-500">No verified skills yet.</p>}
                <VerifiedPortfolio items={application.seeker.portfolioItems.filter((item) => !item.verificationRevoked)} timeZone={zone} empty="No verified projects yet." />
              </article>
            );
          })}
        </Card>
      ) : null}
      {isEmployer && status === "open" ? (
        <Card className="grid gap-3">
          <h2 className="text-lg font-semibold">Invite someone you have worked with</h2>
          <p className="text-sm text-slate-600">An invitation does not skip payment. They accept, you accept, then you pay before the workspace opens.</p>
          {talent.size === 0 ? <p className="text-sm text-slate-600">You can invite talent after a completed project whose payment was released.</p> : null}
          {[...talent.entries()].slice(0, 12).map(([id, name]) => (
            <form key={id} action={`/api/projects/${project.slug}/invite`} method="post" className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-medium">{name}</span>
              <input type="hidden" name="seekerId" value={id} />
              <button className="button-ghost min-h-11 rounded-full px-4 text-sm">Invite</button>
            </form>
          ))}
        </Card>
      ) : null}
      <p className="text-sm"><Link className="quiet-link" href="/projects">All open projects</Link></p>
    </div>
  );
}

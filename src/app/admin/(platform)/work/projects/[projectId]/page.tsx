import Link from "next/link";
import { notFound } from "next/navigation";
import { AdminEmpty, AdminFlash, ConfirmPost, StatusPill, shortDate } from "@/components/admin-ui";
import { adminMoneyLabel, oneParam, safeFlash } from "@/lib/admin-control";
import { prisma } from "@/lib/db";
import { formatProjectMoney, milestoneStatusLabel, projectStatusLabel } from "@/lib/project-loop";
import { parseJson } from "@/lib/json";

export const dynamic = "force-dynamic";

export default async function AdminProjectPage({
  params,
  searchParams,
}: {
  params: Promise<{ projectId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ projectId }, query] = await Promise.all([params, searchParams]);
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    include: {
      employer: { select: { id: true, name: true, email: true, employer: { select: { companyName: true } } } },
      acceptedSeeker: { select: { id: true, name: true, email: true } },
      escrow: true,
      portfolioItem: { select: { id: true, verificationRevoked: true } },
      milestones: { orderBy: { position: "asc" }, select: { id: true, title: true, status: true } },
      disputes: { where: { status: "open" }, select: { id: true }, take: 1 },
    },
  });
  if (!project) notFound();
  const back = `/admin/work/projects/${project.id}`;
  const confirm = oneParam(query.confirm);
  const workspace = Boolean(project.acceptedSeekerId) && project.status !== "open";
  const bothMarked = project.employerCompletedAt !== null && project.seekerCompletedAt !== null;
  const canRelease = Boolean(project.escrow && project.escrow.status !== "released" && project.escrow.status !== "refunded" && bothMarked);
  const money = project.escrow ? adminMoneyLabel("escrow", project.escrow.status, project.escrow.releaseSource) : null;
  const skills = parseJson<string[]>(project.skills, []);

  return (
    <div className="admin-page">
      <header className="admin-page-head">
        <p><Link href="/admin/work">Work</Link></p>
        <h1>{project.title}</h1>
        <p>
          <StatusPill tone={project.status === "completed" ? "good" : project.status === "cancelled" ? "issue" : "pending"}>{projectStatusLabel(project.status as "open")}</StatusPill>
          {project.disputes.length ? <> <StatusPill tone="issue">Flagged</StatusPill></> : null}
        </p>
      </header>
      <AdminFlash notice={safeFlash(oneParam(query.notice))} error={safeFlash(oneParam(query.error))} />
      <section className="admin-panel">
        <h2>Parties</h2>
        <dl className="admin-facts">
          <div><dt>Business</dt><dd><Link href={`/admin/users/${project.employer.id}`}>{project.employer.employer?.companyName || project.employer.name}</Link> · {project.employer.email}</dd></div>
          <div><dt>Talent</dt><dd>{project.acceptedSeeker ? <Link href={`/admin/users/${project.acceptedSeeker.id}`}>{project.acceptedSeeker.name}</Link> : "Not accepted"}</dd></div>
          <div><dt>Budget</dt><dd>{formatProjectMoney(project.budgetMinor, project.currency)}</dd></div>
          <div><dt>Skills</dt><dd>{skills.join(", ") || "—"}</dd></div>
          <div><dt>Business marked complete</dt><dd>{project.employerCompletedAt ? shortDate(project.employerCompletedAt) : "No"}</dd></div>
          <div><dt>Talent marked complete</dt><dd>{project.seekerCompletedAt ? shortDate(project.seekerCompletedAt) : "No"}</dd></div>
          <div><dt>Workspace</dt><dd>{workspace ? <Link href={`/projects/${project.slug}/workspace`}>Open workspace</Link> : "No workspace yet. Accept a talent first."}</dd></div>
          <div><dt>Escrow</dt><dd>{money ? money.label : "None"}</dd></div>
          <div><dt>Outcome card</dt><dd>{project.portfolioItem ? <Link href={`/admin/portfolio/${project.portfolioItem.id}`}>{project.portfolioItem.verificationRevoked ? "Revoked" : "On file"}</Link> : "None"}</dd></div>
        </dl>
      </section>
      <section className="admin-panel">
        <h2>Milestones</h2>
        {project.milestones.length === 0 ? <AdminEmpty>No milestones yet.</AdminEmpty> : (
          <ul className="admin-list">
            {project.milestones.map((milestone) => <li key={milestone.id}>{milestone.title} · <StatusPill tone={milestone.status === "done" ? "good" : milestone.status === "active" ? "pending" : "neutral"}>{milestoneStatusLabel(milestone.status)}</StatusPill></li>)}
          </ul>
        )}
      </section>
      <section className="admin-panel">
        <h2>Intervene</h2>
        {project.status === "cancelled" ? <p className="admin-note">This project is already cancelled. Escrow was not released by this action.</p> : confirm === "force-close" ? (
          <ConfirmPost
            fields={{ action: "force-close", projectId: project.id, returnTo: back }}
            consequence="This cancels the project. Escrow is not released and no outcome card is created."
            submitLabel="Force-close project"
            cancelHref={back}
          />
        ) : <p><Link className={canRelease || confirm === "release" ? "admin-quiet admin-danger" : "admin-primary"} href={`${back}?confirm=force-close`}>Force-close</Link></p>}
        {project.escrow && project.escrow.status !== "released" && project.escrow.status !== "refunded" ? (
          bothMarked && confirm === "release" ? (
            <ConfirmPost
              fields={{ action: "escrow-release", escrowId: project.escrow.id, returnTo: back }}
              consequence="This releases the escrow because both sides marked the project complete. The record will say Released by an administrator. It is not a Paystack confirmation. An outcome card is created."
              submitLabel="Release escrow"
              cancelHref={back}
            />
          ) : bothMarked ? <p><Link className={confirm === "force-close" ? "admin-quiet" : "admin-primary"} href={`${back}?confirm=release`}>Release escrow</Link></p> : <p className="admin-note">Release stays unavailable until both the business and the talent mark the project complete.</p>
        ) : null}
      </section>
    </div>
  );
}

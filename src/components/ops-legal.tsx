import Link from "next/link";
import { AdminEmpty, AdminFlash, AdminTable, StatusPill } from "@/components/admin-ui";
import { LegalContentManager } from "@/components/legal-content-manager";
import { OpsConfirm, OpsShell } from "@/components/ops-shell";
import { oneParam, safeFlash } from "@/lib/admin-control";
import { prisma } from "@/lib/db";
import { LEGAL_DOCUMENTS } from "@/lib/legal-content-settings";
import { parseJson } from "@/lib/json";
import { opsQuery } from "@/lib/ops-board";
import { XAnalytics } from "@/components/x-analytics";
import { dailyTrend, metricFromSeries, trendWindowStart } from "@/lib/x-analytics";

const PATH = "/admin/departments/legal";

const CONSEQUENCES: Record<string, string> = {
  close: "Dismiss closes the dispute. No money is moved and no outcome card is created.",
  refund: "Refund records the escrow as refunded. The payment provider is not contacted.",
  release: "Release pays the escrow out on the project record when the project rules allow it, and may create an outcome card.",
  partial: "Partial stores the amount you enter. Escrow is released only if you also tick release.",
};

export async function LegalDashboard({
  name,
  viewerDepartment,
  query,
}: {
  name: string;
  viewerDepartment: string | null;
  query: Record<string, string | string[] | undefined>;
}) {
  const q = oneParam(query.q).slice(0, 120);
  const status = oneParam(query.status) || "open";
  const caseId = oneParam(query.case);
  const confirm = oneParam(query.confirm);
  const disputes = await prisma.dispute.findMany({
    where: {
      ...(status === "all" ? {} : { status }),
      ...(q ? { OR: [{ id: q }, { reason: { contains: q } }, { project: { title: { contains: q } } }, { openedBy: { email: { contains: q } } }] } : {}),
    },
    orderBy: { createdAt: "desc" },
    take: 30,
    select: {
      id: true, status: true, reason: true, createdAt: true,
      project: { select: { id: true, title: true, status: true } },
      openedBy: { select: { name: true, email: true } },
    },
  });
  const dispute = caseId ? await prisma.dispute.findUnique({
    where: { id: caseId },
    include: {
      openedBy: { select: { id: true, name: true, email: true, status: true } },
      project: {
        include: {
          escrow: true,
          employer: { select: { id: true, name: true, email: true, status: true } },
          acceptedSeeker: { select: { id: true, name: true, email: true, status: true } },
          messages: { orderBy: { createdAt: "asc" }, take: 40, include: { author: { select: { name: true } } } },
          files: { orderBy: { createdAt: "desc" }, take: 20, select: { id: true, filename: true, sizeBytes: true, createdAt: true } },
          milestones: { orderBy: { position: "asc" }, select: { id: true, title: true, status: true } },
          reviews: { take: 10, select: { id: true, authorRole: true, comment: true, outcomeQuality: true, moderated: true } },
        },
      },
    },
  }) : null;
  const requestLogs = await prisma.auditLog.findMany({
    where: { action: "legal.data_request" },
    orderBy: { createdAt: "desc" },
    take: 40,
    select: { id: true, createdAt: true, entityId: true, metadata: true },
  });
  const actions = await prisma.auditLog.findMany({
    where: { action: { startsWith: "legal." } },
    orderBy: { createdAt: "desc" },
    take: 12,
    select: { id: true, createdAt: true, action: true, entityId: true },
  });
  const trendStart = trendWindowStart(14);
  const recentDisputes = await prisma.dispute.findMany({
    where: { createdAt: { gte: trendStart } },
    select: { createdAt: true, status: true },
  });
  const disputeTrend = dailyTrend(recentDisputes.map((row) => row.createdAt), 14);
  const openTrend = dailyTrend(recentDisputes.filter((row) => row.status === "open").map((row) => row.createdAt), 14);
  const highRisk = disputes.filter((item) => item.status === "open" && item.project.status !== "cancelled").length;

  return (
    <OpsShell
      role={viewerDepartment ? "Legal" : "Platform Admin · Legal"}
      name={name}
      action={PATH}
      query={q}
      preserve={{ status, case: caseId }}
      placeholder="Search disputes by project, email, or id"
      sections={[
        { href: "#legal-queue", label: "Disputes" },
        { href: "#legal-analytics", label: "Analytics" },
        { href: "#legal-case", label: "Case" },
        { href: "#legal-requests", label: "Data requests" },
        { href: "#legal-policies", label: "Policies" },
        { href: "#legal-record", label: "Record" },
      ]}
    >
      <AdminFlash notice={safeFlash(oneParam(query.notice))} error={safeFlash(oneParam(query.error))} />
      {confirm === "resolve" && dispute ? (
        <OpsConfirm
          action="/api/admin/departments/legal/ops"
          cancelHref={opsQuery(PATH, { case: dispute.id, q, status }, {})}
          fields={{
            action: "resolve-dispute",
            disputeId: dispute.id,
            resolution: oneParam(query.resolution) || "close",
            partialAmount: oneParam(query.partialAmount),
            partialCurrency: oneParam(query.partialCurrency).toUpperCase(),
            alsoRelease: oneParam(query.alsoRelease) === "1" ? "1" : "0",
          }}
          consequence={CONSEQUENCES[oneParam(query.resolution)] ?? CONSEQUENCES.close}
        />
      ) : null}
      {confirm === "suspend-user" ? (
        <OpsConfirm
          action="/api/admin/departments/legal/ops"
          cancelHref={opsQuery(PATH, { case: caseId, q, status }, {})}
          fields={{ action: "suspend-user", userId: oneParam(query.userId) }}
          consequence="This suspends the account and closes its sessions. It does not delete the account or move money."
        />
      ) : null}
      {confirm === "cancel-project" && dispute ? (
        <OpsConfirm
          action="/api/admin/departments/legal/ops"
          cancelHref={opsQuery(PATH, { case: dispute.id, q, status }, {})}
          fields={{ action: "cancel-project", projectId: dispute.project.id }}
          consequence="This cancels the project. Escrow is not released or refunded. Completed projects cannot be cancelled here."
        />
      ) : null}
      {confirm === "data-request" ? (
        <OpsConfirm
          action="/api/admin/departments/legal/ops"
          cancelHref={PATH}
          fields={{ action: "data-request", userId: oneParam(query.userId), kind: oneParam(query.kind) || "access", status: oneParam(query.requestStatus) || "open" }}
          consequence="This adds an immutable audit entry for the data request. It does not delete the account by itself."
        />
      ) : null}
      <section id="legal-queue" className="ops-section">
        <div className="ops-section-head">
          <h1>Legal</h1>
          <form action={PATH} method="get" className="ops-filters">
            {q ? <input type="hidden" name="q" value={q} /> : null}
            <label>Status<select name="status" defaultValue={status}><option value="open">Open</option><option value="resolved">Resolved</option><option value="all">All</option></select></label>
            <button type="submit">Filter</button>
          </form>
        </div>
        {highRisk > 0 ? <p className="ops-warn">{highRisk} open dispute{highRisk === 1 ? "" : "s"} still sit on a project that is not cancelled.</p> : null}
        {disputes.length === 0 ? <AdminEmpty>No disputes match.</AdminEmpty> : (
          <AdminTable>
            <thead><tr><th>Opened</th><th>Project</th><th>By</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {disputes.map((item) => (
                <tr key={item.id}>
                  <td>{item.createdAt.toLocaleDateString()}</td>
                  <td>{item.project.title}<span className="ops-muted">{item.project.status}</span></td>
                  <td>{item.openedBy.name}<span className="ops-muted">{item.openedBy.email}</span></td>
                  <td><StatusPill tone={item.status === "open" ? "issue" : "good"}>{item.status}</StatusPill></td>
                  <td><Link href={opsQuery(PATH, { q, status }, { case: item.id })}>Open case</Link></td>
                </tr>
              ))}
            </tbody>
          </AdminTable>
        )}
      </section>
      <section id="legal-analytics" className="ops-section">
        <XAnalytics
          title="Dispute plane"
          rangeLabel="Last 14 days"
          chartId="legal-analytics-chart"
          points={disputeTrend.map((point) => point.label)}
          metrics={[
            metricFromSeries("disputes", "Disputes opened", disputeTrend),
            metricFromSeries("open", "Still open", openTrend),
          ]}
        />
      </section>
      <section id="legal-case" className="ops-section">
        {!dispute ? <AdminEmpty>Open a case to see messages, files, milestones, and reviews.</AdminEmpty> : (
          <div className="ops-split">
            <div>
              <h2>{dispute.project.title}</h2>
              <p className="ops-note">{dispute.reason}</p>
              <p className="ops-note">Opened by {dispute.openedBy.email}. Employer {dispute.project.employer.email}. Talent {dispute.project.acceptedSeeker?.email ?? "not assigned"}.</p>
              <h3>Messages</h3>
              {dispute.project.messages.length === 0 ? <AdminEmpty>No workspace messages.</AdminEmpty> : (
                <ol className="ops-timeline">
                  {dispute.project.messages.map((message) => (
                    <li key={message.id}><strong>{message.author.name}</strong> <span className="ops-muted">{message.createdAt.toLocaleString()}</span><p>{message.body}</p></li>
                  ))}
                </ol>
              )}
              <h3>Files</h3>
              {dispute.project.files.length === 0 ? <AdminEmpty>No files.</AdminEmpty> : (
                <ul className="ops-list">
                  {dispute.project.files.map((file) => (
                    <li key={file.id}><a href={`/api/admin/departments/legal/files/${file.id}`}>{file.filename}</a><span className="ops-muted">{file.sizeBytes.toLocaleString()} bytes</span></li>
                  ))}
                </ul>
              )}
              <h3>Milestones</h3>
              <ul className="ops-list">{dispute.project.milestones.map((item) => <li key={item.id}><span>{item.title}</span><span>{item.status}</span></li>)}</ul>
              <h3>Reviews</h3>
              {dispute.project.reviews.length === 0 ? <AdminEmpty>No reviews.</AdminEmpty> : (
                <ul className="ops-list">{dispute.project.reviews.map((review) => <li key={review.id}><span>{review.authorRole}</span><span>Quality {review.outcomeQuality}</span><span>{review.moderated ? "Hidden" : review.comment.slice(0, 140)}</span></li>)}</ul>
              )}
            </div>
            <aside className="ops-aside">
              <h3>Resolve</h3>
              {dispute.status !== "open" ? <p className="ops-note">This dispute is {dispute.status}. Resolution {dispute.resolution ?? "not recorded"}.</p> : (
                <form action={PATH} method="get" className="ops-stack">
                  <input type="hidden" name="case" value={dispute.id} />
                  <input type="hidden" name="confirm" value="resolve" />
                  <label>Outcome<select name="resolution" defaultValue="close"><option value="close">Dismiss</option><option value="release">Release funds</option><option value="refund">Refund</option><option value="partial">Partial</option></select></label>
                  <label>Partial amount, minor units<input name="partialAmount" inputMode="numeric" /></label>
                  <label>Currency<input name="partialCurrency" maxLength={3} placeholder="USD" /></label>
                  <label className="ops-check"><input type="checkbox" name="alsoRelease" value="1" /> Also release on a partial</label>
                  <button type="submit">Review outcome</button>
                </form>
              )}
              <h3>Hold</h3>
              <p><Link href={opsQuery(PATH, { case: dispute.id }, { confirm: "cancel-project" })}>Cancel project</Link></p>
              <p><Link href={opsQuery(PATH, { case: dispute.id }, { confirm: "suspend-user", userId: dispute.openedBy.id })}>Suspend {dispute.openedBy.name}</Link></p>
              <p><Link href={opsQuery(PATH, { case: dispute.id }, { confirm: "suspend-user", userId: dispute.project.employer.id })}>Suspend employer</Link></p>
            </aside>
          </div>
        )}
      </section>
      <section id="legal-requests" className="ops-section">
        <h2>Data requests</h2>
        <form action={PATH} method="get" className="ops-filters">
          <input type="hidden" name="confirm" value="data-request" />
          <label>User id<input name="userId" required /></label>
          <label>Kind<select name="kind"><option value="access">Access</option><option value="deletion">Deletion</option></select></label>
          <label>Status<select name="requestStatus"><option value="open">Open</option><option value="closed">Closed</option></select></label>
          <button type="submit">Review request</button>
        </form>
        {requestLogs.length === 0 ? <AdminEmpty>No data requests recorded.</AdminEmpty> : (
          <ul className="ops-list">
            {requestLogs.map((row) => {
              const meta = parseJson<{ kind?: string; status?: string; email?: string }>(row.metadata, {});
              return <li key={row.id}><span>{row.createdAt.toLocaleString()}</span><span>{meta.email ?? row.entityId}</span><span>{meta.kind} · {meta.status}</span></li>;
            })}
          </ul>
        )}
      </section>
      <section id="legal-policies" className="ops-section">
        <h2>Policy versions</h2>
        <ul className="ops-list">
          {LEGAL_DOCUMENTS.map((document) => <li key={document.slug}><Link href={document.href}>{document.label}</Link><span className="ops-muted">{document.slug}</span></li>)}
        </ul>
        <LegalContentManager />
      </section>
      <section id="legal-record" className="ops-section">
        <h2>Legal actions</h2>
        {actions.length === 0 ? <AdminEmpty>No legal actions recorded yet.</AdminEmpty> : (
          <ul className="ops-timeline">
            {actions.map((row) => <li key={row.id}><strong>{row.action}</strong> <span className="ops-muted">{row.createdAt.toLocaleString()} · {row.entityId ?? ""}</span></li>)}
          </ul>
        )}
      </section>
    </OpsShell>
  );
}

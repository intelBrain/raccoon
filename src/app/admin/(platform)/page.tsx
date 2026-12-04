import Link from "next/link";
import { AdminFlash, shortDate } from "@/components/admin-ui";
import { addRevenue, oneParam, safeFlash } from "@/lib/admin-control";
import { prisma } from "@/lib/db";
import { formatProjectMoney } from "@/lib/project-loop";

export const dynamic = "force-dynamic";

export default async function PlatformOverviewPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = await searchParams;
  const notice = safeFlash(oneParam(query.notice) || (query.accountUpdated === "1" ? "Account status updated." : ""));
  const error = safeFlash(oneParam(query.error));
  const [
    users,
    activeProjects,
    completedProjects,
    succeededCount,
    releasedCount,
    openDisputes,
    succeededGroups,
    releasedGroups,
    audits,
    failedPayments,
    failedEscrows,
    disputes,
  ] = await Promise.all([
    prisma.user.count({ where: { deletedAt: null, role: { in: ["seeker", "employer"] } } }),
    prisma.project.count({ where: { status: { in: ["accepted", "in_progress"] } } }),
    prisma.project.count({ where: { status: "completed" } }),
    prisma.payment.count({ where: { status: "succeeded" } }),
    prisma.projectEscrow.count({ where: { status: "released" } }),
    prisma.dispute.count({ where: { status: "open" } }),
    prisma.payment.groupBy({ by: ["currency"], where: { status: "succeeded" }, _sum: { amountMinor: true } }),
    prisma.projectEscrow.groupBy({ by: ["currency"], where: { status: "released" }, _sum: { amountMinor: true } }),
    prisma.auditLog.findMany({
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      take: 8,
      include: { user: { select: { name: true } } },
    }),
    prisma.payment.findMany({
      where: { status: "failed", opsResolvedAt: null },
      orderBy: { createdAt: "desc" },
      take: 5,
      select: { id: true, amountMinor: true, currency: true, createdAt: true },
    }),
    prisma.projectEscrow.findMany({
      where: { status: "failed", opsResolvedAt: null },
      orderBy: { createdAt: "desc" },
      take: 5,
      select: { id: true, amountMinor: true, currency: true, createdAt: true, project: { select: { title: true } } },
    }),
    prisma.dispute.findMany({
      where: { status: "open" },
      orderBy: { createdAt: "desc" },
      take: 5,
      select: { id: true, reason: true, createdAt: true, project: { select: { title: true } } },
    }),
  ]);
  const revenue = addRevenue([
    ...succeededGroups.map((row) => ({ currency: row.currency, amountMinor: row._sum.amountMinor ?? 0 })),
    ...releasedGroups.map((row) => ({ currency: row.currency, amountMinor: row._sum.amountMinor ?? 0 })),
  ]);
  const alerts = failedPayments.length + failedEscrows.length + disputes.length;

  return (
    <div className="admin-page">
      <header className="admin-page-head">
        <h1>Overview</h1>
        <p>Counts for the live platform. Amounts stay in the currency they were charged.</p>
      </header>
      <AdminFlash notice={notice} error={error} />
      <section className="admin-metrics" aria-label="Counts">
        <Link href="/admin/users"><span>Users</span><strong>{users.toLocaleString()}</strong></Link>
        <Link href="/admin/work"><span>Active projects</span><strong>{activeProjects.toLocaleString()}</strong><small>Accepted or in progress</small></Link>
        <Link href="/admin/work?pStatus=completed"><span>Completed projects</span><strong>{completedProjects.toLocaleString()}</strong></Link>
        <Link href="/admin/payments"><span>Succeeded or released</span><strong>{(succeededCount + releasedCount).toLocaleString()}</strong></Link>
        <Link href="/admin/disputes?status=open"><span>Pending disputes</span><strong>{openDisputes.toLocaleString()}</strong></Link>
      </section>
      <section className="admin-panel">
        <h2>Revenue by currency</h2>
        <p className="admin-note">Released escrow and succeeded payments, summed separately by currency. There is no combined total.</p>
        {revenue.length === 0 ? <p className="admin-empty">No released or succeeded payments yet.</p> : (
          <ul className="admin-revenue">
            {revenue.map((row) => <li key={row.currency}><strong>{formatProjectMoney(row.amountMinor, row.currency)}</strong></li>)}
          </ul>
        )}
      </section>
      <section className="admin-panel">
        <h2>Alerts</h2>
        {alerts === 0 ? <p className="admin-empty">No failed payments or open disputes.</p> : (
          <ul className="admin-alert-list">
            {failedPayments.map((row) => (
              <li key={row.id}><span className="admin-pill is-issue">Failed</span> Payment {formatProjectMoney(row.amountMinor, row.currency)} · {shortDate(row.createdAt)} · <Link href="/admin/payments?status=failed">Review</Link></li>
            ))}
            {failedEscrows.map((row) => (
              <li key={row.id}><span className="admin-pill is-issue">Failed</span> Escrow {row.project.title} · {formatProjectMoney(row.amountMinor, row.currency)} · <Link href="/admin/payments?status=failed&type=escrow">Review</Link></li>
            ))}
            {disputes.map((row) => (
              <li key={row.id}><span className="admin-pill is-pending">Open</span> {row.project.title}: {row.reason.slice(0, 120)} · <Link href={`/admin/disputes/${row.id}`}>Open</Link></li>
            ))}
          </ul>
        )}
      </section>
      <section className="admin-panel">
        <div className="admin-panel-head">
          <h2>Recent audit</h2>
          <Link href="/admin/audit">Full log</Link>
        </div>
        {audits.length === 0 ? <p className="admin-empty">No audit entries yet.</p> : (
          <table className="admin-table">
            <thead><tr><th>When</th><th>Who</th><th>What</th><th>Target</th></tr></thead>
            <tbody>
              {audits.map((row) => (
                <tr key={row.id}>
                  <td>{shortDate(row.createdAt)}</td>
                  <td>{row.user?.name ?? "System"}</td>
                  <td>{row.action}</td>
                  <td>{row.entity}{row.entityId ? ` ${row.entityId}` : ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}

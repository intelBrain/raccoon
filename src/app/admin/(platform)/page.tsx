import Link from "next/link";
import { ExcelExport } from "@/components/excel-export";
import { AdminFlash, shortDate } from "@/components/admin-ui";
import { DepartmentActions } from "@/components/department-actions";
import { addRevenue, oneParam, safeFlash } from "@/lib/admin-control";
import { APPLICATION_STAGES } from "@/lib/application-policy";
import { prisma } from "@/lib/db";
import { parseJson } from "@/lib/json";
import { formatProjectMoney } from "@/lib/project-loop";
import { XAnalytics } from "@/components/x-analytics";
import { TREND_YEAR_DAYS, dailyTrend, metricFromSeries, trendWindowStart } from "@/lib/x-analytics";

export const dynamic = "force-dynamic";

export default async function PlatformOverviewPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = await searchParams;
  const notice = safeFlash(oneParam(query.notice) || (query.accountUpdated === "1" ? "Account status updated." : ""));
  const error = safeFlash(oneParam(query.error));
  const now = new Date();
  const [
    users,
    activeProjects,
    completedProjects,
    succeededCount,
    releasedCount,
    openDisputes,
    succeededGroups,
    releasedGroups,
    failedPayments,
    failedEscrows,
    disputes,
    recentApplications,
    recentProjectApplications,
  ] = await Promise.all([
    prisma.user.count({ where: { deletedAt: null, role: { in: ["seeker", "employer"] } } }),
    prisma.project.count({ where: { status: { in: ["accepted", "in_progress"] } } }),
    prisma.project.count({ where: { status: "completed" } }),
    prisma.payment.count({ where: { status: "succeeded" } }),
    prisma.projectEscrow.count({ where: { status: "released" } }),
    prisma.dispute.count({ where: { status: "open" } }),
    prisma.payment.groupBy({ by: ["currency"], where: { status: "succeeded" }, _sum: { amountMinor: true } }),
    prisma.projectEscrow.groupBy({ by: ["currency"], where: { status: "released" }, _sum: { amountMinor: true } }),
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
    prisma.application.findMany({
      orderBy: { createdAt: "desc" },
      take: 6,
      select: {
        id: true,
        stage: true,
        createdAt: true,
        seeker: { select: { name: true } },
        job: { select: { title: true } },
      },
    }),
    prisma.projectApplication.findMany({
      orderBy: { createdAt: "desc" },
      take: 6,
      select: {
        id: true,
        status: true,
        createdAt: true,
        seeker: { select: { name: true } },
        project: { select: { id: true, title: true } },
      },
    }),
  ]);
  const revenue = addRevenue([
    ...succeededGroups.map((row) => ({ currency: row.currency, amountMinor: row._sum.amountMinor ?? 0 })),
    ...releasedGroups.map((row) => ({ currency: row.currency, amountMinor: row._sum.amountMinor ?? 0 })),
  ]);
  const alerts = failedPayments.length + failedEscrows.length + disputes.length;
  const activeSince = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  const trendStart = trendWindowStart(TREND_YEAR_DAYS, now);
  const [cancelledProjects, recentSignins, locations, noticeFlag, businesses, signupRows, jobRows, applicationRows] = await Promise.all([
    prisma.project.count({ where: { status: "cancelled" } }),
    prisma.user.count({ where: { deletedAt: null, role: { in: ["seeker", "employer"] }, lastLoginAt: { gte: activeSince } } }),
    prisma.job.groupBy({ by: ["location"], where: { deletedAt: null }, _count: true, orderBy: { _count: { location: "desc" } }, take: 5 }),
    prisma.featureFlag.findUnique({ where: { key: "platform.notice" } }),
    prisma.user.findMany({
      where: { deletedAt: null, role: "employer", status: "active" },
      select: { id: true, name: true, email: true, employer: { select: { companyName: true } } },
      orderBy: { name: "asc" },
      take: 80,
    }),
    prisma.user.findMany({ where: { deletedAt: null, createdAt: { gte: trendStart, lte: now } }, select: { createdAt: true } }),
    prisma.job.findMany({ where: { deletedAt: null, createdAt: { gte: trendStart, lte: now } }, select: { createdAt: true } }),
    prisma.application.findMany({ where: { createdAt: { gte: trendStart, lte: now } }, select: { createdAt: true } }),
  ]);
  const signupTrend = dailyTrend(signupRows.map((row) => row.createdAt), TREND_YEAR_DAYS, now);
  const jobTrend = dailyTrend(jobRows.map((row) => row.createdAt), TREND_YEAR_DAYS, now);
  const applicationTrend = dailyTrend(applicationRows.map((row) => row.createdAt), TREND_YEAR_DAYS, now);
  const finished = completedProjects + cancelledProjects + activeProjects;
  const completion = finished === 0 ? 0 : Math.round((completedProjects / finished) * 100);
  const noticePayload = parseJson<{ message?: string; maintenance?: boolean }>(noticeFlag?.payload, {});

  return (
    <div className="admin-page">
      <header className="admin-page-head">
        <h1>Control</h1>
        <p>Accounts, listings, payments, disputes, and the site.</p>
        <div className="report-export-row">
          <Link className="admin-action-button" href="/admin/listings">View all jobs and projects</Link>
          <a className="admin-action-button" href="/api/reports/operations?format=pdf" download>Export PDF</a>
          <ExcelExport scope="operations" appearance="admin" />
        </div>
      </header>
      <AdminFlash notice={notice} error={error} />
      <section className="x-surface admin-metrics" aria-label="Counts">
        <Link href="/admin/users"><span>Users</span><strong>{users.toLocaleString()}</strong></Link>
        <Link href="/admin/work"><span>Active projects</span><strong>{activeProjects.toLocaleString()}</strong><small>Accepted or in progress</small></Link>
        <Link href="/admin/work?pStatus=completed"><span>Completed projects</span><strong>{completedProjects.toLocaleString()}</strong></Link>
        <Link href="/admin/payments"><span>Succeeded or released</span><strong>{(succeededCount + releasedCount).toLocaleString()}</strong></Link>
        <Link href="/admin/disputes?status=open"><span>Pending disputes</span><strong>{openDisputes.toLocaleString()}</strong></Link>
      </section>
      <section className="admin-panel" aria-label="Platform control">
        <h2>Control</h2>
        <div className="admin-control-grid">
          <Link href="/admin/payments"><strong>Payments</strong><span>Every payment, freeze, and escrow</span></Link>
          <Link href="/admin/payments?type=escrow"><strong>Escrow</strong><span>Hold or complete project pay</span></Link>
          <Link href="/admin/users"><strong>Accounts</strong><span>Open, freeze, or remove</span></Link>
          <Link href="/admin/disputes"><strong>Disputes</strong><span>Decide open cases</span></Link>
          <Link href="/admin/listings"><strong>Listings</strong><span>Edit every job and project</span></Link>
          <Link href="/admin/work"><strong>Live work</strong><span>Close a project or release pay</span></Link>
          <Link href="/admin/mail"><strong>Mail</strong><span>Send email and create mailboxes</span></Link>
          <Link href="/admin/portfolio"><strong>Outcome cards</strong><span>Edit or revoke a card</span></Link>
          <Link href="/admin/settings"><strong>Fees and site</strong><span>Prices, homepage, and flags</span></Link>
          <Link href="/admin/departments"><strong>Departments</strong><span>Staff and their workspaces</span></Link>
          <Link href="/admin/audit"><strong>System log</strong><span>Every recorded action</span></Link>
          <Link href="/admin/records"><strong>Records</strong><span>Stored platform records</span></Link>
        </div>
      </section>
      <XAnalytics
        title="Platform plane"
        rangeLabel="Last 30 days"
        chartId="platform-analytics-chart"
        points={signupTrend.map((point) => point.label)}
        metrics={[
          metricFromSeries("signups", "Signups", signupTrend),
          metricFromSeries("jobs", "Jobs", jobTrend),
          metricFromSeries("applications", "Applications", applicationTrend),
        ]}
      />
      <DepartmentActions
        department="human-resources"
        employers={businesses.map((business) => ({
          id: business.id,
          name: business.name,
          email: business.email,
          companyName: business.employer?.companyName ?? business.name,
        }))}
      />
      <section className="admin-panel" aria-label="Happening now">
        <h2>Happening now</h2>
        <div className="admin-live">
          {recentApplications.length === 0 && recentProjectApplications.length === 0 ? <p className="admin-empty">No applications yet.</p> : null}
          {recentApplications.map((item) => (
            <article key={item.id}>
              <p><strong>{item.seeker.name}</strong> applied to {item.job.title}</p>
              <p className="admin-note">{shortDate(item.createdAt)} · {item.stage.replaceAll("_", " ")}</p>
              <form className="admin-filters" action="/api/applications/stage" method="post">
                <input type="hidden" name="id" value={item.id} />
                <input type="hidden" name="returnTo" value="/admin" />
                <label>
                  Stage
                  <select name="stage" defaultValue={APPLICATION_STAGES.includes(item.stage as (typeof APPLICATION_STAGES)[number]) ? item.stage : "applied"}>
                    {APPLICATION_STAGES.map((stage) => <option key={stage} value={stage}>{stage.replaceAll("_", " ")}</option>)}
                  </select>
                </label>
                <button type="submit">Update</button>
              </form>
            </article>
          ))}
          {recentProjectApplications.map((item) => (
            <article key={item.id}>
              <p><strong>{item.seeker.name}</strong> · {item.project.title}</p>
              <p className="admin-note">{shortDate(item.createdAt)} · {item.status.replaceAll("_", " ")} · <Link href={`/admin/work/projects/${item.project.id}`}>Open project</Link></p>
            </article>
          ))}
        </div>
      </section>
      <section className="exec-snapshot" aria-label="Executive snapshot">
        <header>
          <h2>Executive snapshot</h2>
          <p>Completion is all projects. Sign-ins are the last 30 days.</p>
        </header>
        <div className="exec-grid">
          <Link href="/admin/work"><span>Completion</span><strong>{completion}%</strong><small>{completedProjects.toLocaleString()} completed</small></Link>
          <Link href="/admin/users"><span>Signed in</span><strong>{recentSignins.toLocaleString()}</strong><small>of {users.toLocaleString()} accounts</small></Link>
          <Link href="/admin/disputes?status=open"><span>Open disputes</span><strong>{openDisputes.toLocaleString()}</strong><small>{alerts.toLocaleString()} alerts</small></Link>
          <Link href="/admin/payments"><span>Cleared payments</span><strong>{(succeededCount + releasedCount).toLocaleString()}</strong><small>{revenue[0] ? formatProjectMoney(revenue[0].amountMinor, revenue[0].currency) : "No revenue yet"}</small></Link>
        </div>
        <div className="exec-locations">
          <h3>Job locations</h3>
          {locations.length === 0 ? <p>No job locations yet.</p> : (
            <ul>
              {locations.map((row) => {
                const top = locations[0]?._count || 1;
                return (
                  <li key={row.location}>
                    <span>{row.location || "Unspecified"}</span>
                    <span className="exec-bar" style={{ width: `${Math.max(8, Math.round((row._count / top) * 100))}%` }} />
                    <strong>{row._count.toLocaleString()}</strong>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        <details className="exec-notice">
          <summary>Site notice · {noticePayload.maintenance ? "banner on" : "banner off"}</summary>
          <form action="/api/admin/announcement" method="post">
            <label>Message<input name="message" maxLength={240} defaultValue={noticePayload.message ?? ""} placeholder="Short notice" /></label>
            <label className="ops-check"><input type="checkbox" name="maintenance" value="1" defaultChecked={Boolean(noticePayload.maintenance)} /> Maintenance banner</label>
            <label className="ops-check"><input type="checkbox" name="confirm" value="yes" required /> Show this on every public page</label>
            <button type="submit">Save notice</button>
          </form>
        </details>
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
              <li key={row.id}><span className="admin-pill is-issue">Failed</span><span>Payment {formatProjectMoney(row.amountMinor, row.currency)} · {shortDate(row.createdAt)}</span><Link href="/admin/payments?status=failed">Review</Link></li>
            ))}
            {failedEscrows.map((row) => (
              <li key={row.id}><span className="admin-pill is-issue">Failed</span><span>Escrow {row.project.title} · {formatProjectMoney(row.amountMinor, row.currency)}</span><Link href="/admin/payments?status=failed&type=escrow">Review</Link></li>
            ))}
            {disputes.map((row) => (
              <li key={row.id}><span className="admin-pill is-pending">Open</span><span>{row.project.title}: {row.reason.slice(0, 120)}</span><Link href={`/admin/disputes/${row.id}`}>Open</Link></li>
            ))}
          </ul>
        )}
      </section>
      <section className="admin-panel">
        <div className="admin-panel-head">
          <h2>Recent activity</h2>
          <Link href="/admin/audit">Open the log</Link>
        </div>
        <p className="admin-note"><Link href="/admin/audit">Every action is on the system log, 12 at a time.</Link></p>
      </section>
    </div>
  );
}

import { AdminEmpty, AdminFlash, AdminPager, AdminTable, StatusPill } from "@/components/admin-ui";
import { OpsMetrics, OpsShell } from "@/components/ops-shell";
import { oneParam, pageWindow, parsePage, safeFlash } from "@/lib/admin-control";
import { prisma } from "@/lib/db";
import { opsQuery } from "@/lib/ops-board";
import { XAnalytics } from "@/components/x-analytics";
import { dailyTrend, metricFromSeries, trendWindowStart } from "@/lib/x-analytics";

const PATH = "/admin/departments/it";

function light(count: number, warnAt: number, badAt: number): "good" | "pending" | "issue" {
  if (count >= badAt) return "issue";
  if (count >= warnAt) return "pending";
  return "good";
}

export async function ItDashboard({
  name,
  viewerDepartment,
  query,
}: {
  name: string;
  viewerDepartment: string | null;
  query: Record<string, string | string[] | undefined>;
}) {
  const q = oneParam(query.q).slice(0, 120);
  const view = oneParam(query.view) === "all" ? "all" : "alerts";
  const page = parsePage(query.page);
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const now = new Date();
  const logWhere = {
    ...(view === "alerts" && !q ? { action: { contains: "fail" } } : {}),
    ...(q ? { OR: [{ action: { contains: q } }, { entity: { contains: q } }, { entityId: q }, { user: { email: { contains: q } } }] } : {}),
  };
  const trendStart = trendWindowStart(14, now);
  const [failedLogins, failedPayments, auditCount, openTickets, activeSessions, logCount, tickets, trendLogs] = await Promise.all([
    prisma.auditLog.count({ where: { action: "auth.login.failed", createdAt: { gte: since } } }),
    prisma.payment.count({ where: { status: "failed", createdAt: { gte: since } } }),
    prisma.auditLog.count({ where: { createdAt: { gte: since } } }),
    prisma.departmentInboxMessage.count({ where: { department: "it", readAt: null } }),
    prisma.session.count({ where: { expiresAt: { gt: now } } }),
    prisma.auditLog.count({ where: logWhere }),
    prisma.departmentInboxMessage.findMany({
      where: { department: "it", ...(q ? { OR: [{ subject: { contains: q } }, { fromAddress: { contains: q } }] } : {}) },
      orderBy: { receivedAt: "desc" },
      take: 8,
      select: { id: true, subject: true, fromAddress: true, receivedAt: true, readAt: true },
    }),
    prisma.auditLog.findMany({
      where: { createdAt: { gte: trendStart, lte: now } },
      select: { createdAt: true, action: true },
    }),
  ]);
  const window = pageWindow(page, logCount);
  const logs = await prisma.auditLog.findMany({
    where: logWhere,
    orderBy: { createdAt: "desc" },
    skip: window.skip,
    take: 25,
    select: { id: true, createdAt: true, action: true, entity: true, entityId: true, ip: true, user: { select: { email: true } } },
  });
  const sessions = await prisma.session.findMany({
    where: { expiresAt: { gt: now }, ...(q ? { user: { email: { contains: q } } } : {}) },
    orderBy: { createdAt: "desc" },
    take: 15,
    select: { id: true, createdAt: true, expiresAt: true, ip: true, userAgent: true, user: { select: { email: true, status: true } } },
  });
  const eventTrend = dailyTrend(trendLogs.map((row) => row.createdAt), 14, now);
  const failureTrend = dailyTrend(trendLogs.filter((row) => row.action.includes("fail")).map((row) => row.createdAt), 14, now);
  const current = { q, view };

  return (
    <OpsShell
      role={viewerDepartment ? "IT" : "Platform Admin · IT"}
      name={name}
      action={PATH}
      query={q}
      preserve={{ view }}
      placeholder="Search logs, emails, or tickets"
      sections={[
        { href: "#it-status", label: "Status" },
        { href: "#it-analytics", label: "Analytics" },
        { href: "#it-alerts", label: "Alerts" },
        { href: "#it-logs", label: "Logs" },
        { href: "#it-sessions", label: "Sessions" },
      ]}
    >
      <AdminFlash notice={safeFlash(oneParam(query.notice))} error={safeFlash(oneParam(query.error))} />
      <section id="it-status" className="ops-section">
        <h1>IT</h1>
        <p className="ops-note">Status is taken from records already stored. There is no separate metrics service.</p>
        <OpsMetrics items={[
          { label: "Records", value: "Available", detail: "This page loaded from the database", tone: "good" },
          { label: "Failed sign-ins · 24h", value: failedLogins.toLocaleString(), tone: light(failedLogins, 1, 5) },
          { label: "Failed payments · 24h", value: failedPayments.toLocaleString(), tone: light(failedPayments, 1, 3) },
          { label: "Unread IT mail", value: openTickets.toLocaleString(), tone: light(openTickets, 1, 10) },
          { label: "Audit events · 24h", value: auditCount.toLocaleString(), tone: "neutral" },
          { label: "Active sessions", value: activeSessions.toLocaleString(), detail: "Unexpired sessions, tokens hidden", tone: "neutral" },
        ]} />
      </section>
      <section id="it-analytics" className="ops-section">
        <XAnalytics
          title="Audit plane"
          rangeLabel="Last 14 days"
          chartId="it-analytics-chart"
          points={eventTrend.map((point) => point.label)}
          metrics={[
            metricFromSeries("events", "Audit events", eventTrend),
            metricFromSeries("failures", "Failures", failureTrend),
          ]}
        />
      </section>
      <section id="it-alerts" className="ops-section">
        <h2>Mail and reports</h2>
        {tickets.length === 0 ? <AdminEmpty>No IT mailbox messages.</AdminEmpty> : (
          <ul className="ops-list">
            {tickets.map((ticket) => (
              <li key={ticket.id}>
                <StatusPill tone={ticket.readAt ? "neutral" : "pending"}>{ticket.readAt ? "Read" : "New"}</StatusPill>
                <span>{ticket.subject}</span>
                <span className="ops-muted">{ticket.fromAddress} · {ticket.receivedAt.toLocaleString()}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section id="it-logs" className="ops-section">
        <div className="ops-section-head">
          <h2>Logs</h2>
          <form action={PATH} method="get" className="ops-filters">
            {q ? <input type="hidden" name="q" value={q} /> : null}
            <label>Show<select name="view" defaultValue={view}><option value="alerts">Failures</option><option value="all">All events</option></select></label>
            <button type="submit">Apply</button>
          </form>
        </div>
        {logs.length === 0 ? <AdminEmpty>No log rows for this filter.</AdminEmpty> : (
          <AdminTable>
            <thead><tr><th>When</th><th>Action</th><th>Entity</th><th>Account</th><th>IP</th></tr></thead>
            <tbody>
              {logs.map((row) => (
                <tr key={row.id}>
                  <td>{row.createdAt.toLocaleString()}</td>
                  <td>{row.action}</td>
                  <td>{row.entity}{row.entityId ? ` ${row.entityId.slice(0, 8)}` : ""}</td>
                  <td>{row.user?.email ?? "System"}</td>
                  <td>{row.ip ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </AdminTable>
        )}
        <AdminPager label="Logs" {...window} total={logCount} previousHref={window.page > 1 ? opsQuery(PATH, current, { page: String(window.page - 1) }) : null} nextHref={window.page < window.pages ? opsQuery(PATH, current, { page: String(window.page + 1) }) : null} />
      </section>
      <section id="it-sessions" className="ops-section">
        <h2>Sessions</h2>
        <p className="ops-note">View only. Session tokens are not shown and cannot be edited here.</p>
        {sessions.length === 0 ? <AdminEmpty>No active sessions match.</AdminEmpty> : (
          <AdminTable>
            <thead><tr><th>Account</th><th>Status</th><th>Started</th><th>Expires</th><th>IP</th><th>Client</th></tr></thead>
            <tbody>
              {sessions.map((session) => (
                <tr key={session.id}>
                  <td>{session.user.email}</td>
                  <td>{session.user.status}</td>
                  <td>{session.createdAt.toLocaleString()}</td>
                  <td>{session.expiresAt.toLocaleString()}</td>
                  <td>{session.ip ?? "—"}</td>
                  <td>{(session.userAgent ?? "—").slice(0, 80)}</td>
                </tr>
              ))}
            </tbody>
          </AdminTable>
        )}
      </section>
    </OpsShell>
  );
}

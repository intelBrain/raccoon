import { redirect } from "next/navigation";
import Link from "next/link";
import { currentUser, isPlatformAdmin } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { Badge, Button, Card } from "@/components/ui";
import { AdminAnalytics, AdminAnalyticsCharts } from "@/components/admin-analytics";
import { AdminUserAccounts } from "@/components/admin-user-accounts";
import { LocalizedTimestamp } from "@/components/localized-timestamp";
import { AdminGoldBadge } from "@/components/verified-badge";
import { DEPARTMENTS } from "@/lib/department-types";
import { getBlackNovemberPromo } from "@/lib/promo";
import { getSocialLinks } from "@/lib/social";
import { AdminSiteSettings } from "@/components/admin-site-settings";

export const dynamic = "force-dynamic";

function dayKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<{ accountUpdated?: string; reviewUpdated?: string; refund?: string }>;
}) {
  const query = await searchParams;
  const user = await currentUser();
  if (!user) redirect("/login");
  if (user.role !== "admin") redirect("/");
  if (!isPlatformAdmin(user)) redirect("/admin/departments");

  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const trendStart = new Date(today);
  trendStart.setDate(trendStart.getDate() - 13);
  const monthStart = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  const [promo, socialLinks] = await Promise.all([getBlackNovemberPromo(), getSocialLinks()]);

  const [
    users,
    userCount,
    activeToday,
    activeMonth,
    jobCount,
    openJobCount,
    totalJobViews,
    jobTrendRows,
    applications,
    applicationCount,
    applicationTrendRows,
    connections,
    payments,
    paymentCount,
    paymentStatusRows,
    revenueByCurrency,
    events,
    trendEvents,
    flags,
    audits,
  ] = await Promise.all([
    prisma.user.findMany({
      where: { deletedAt: null },
      include: { wallet: true },
      orderBy: { createdAt: "desc" },
    }),
    prisma.user.count({ where: { deletedAt: null } }),
    prisma.user.count({ where: { deletedAt: null, lastLoginAt: { gte: today } } }),
    prisma.user.count({ where: { deletedAt: null, lastLoginAt: { gte: monthStart } } }),
    prisma.job.count({ where: { deletedAt: null } }),
    prisma.job.count({ where: { deletedAt: null, status: "open" } }),
    prisma.job.aggregate({ where: { deletedAt: null }, _sum: { views: true } }),
    prisma.job.findMany({ where: { createdAt: { gte: trendStart }, deletedAt: null }, select: { createdAt: true } }),
    prisma.application.groupBy({
      by: ["stage"],
      where: { job: { deletedAt: null }, seeker: { deletedAt: null } },
      _count: true,
    }),
    prisma.application.count({ where: { job: { deletedAt: null }, seeker: { deletedAt: null } } }),
    prisma.application.findMany({
      where: {
        createdAt: { gte: trendStart },
        job: { deletedAt: null },
        seeker: { deletedAt: null },
      },
      select: { createdAt: true },
    }),
    prisma.connection.groupBy({ by: ["status"], _count: true }),
    prisma.payment.findMany({ orderBy: { createdAt: "desc" }, take: 20 }),
    prisma.payment.count(),
    prisma.payment.groupBy({ by: ["status"], _count: true }),
    prisma.payment.groupBy({
      by: ["currency"],
      where: { status: "succeeded" },
      _sum: { amountMinor: true },
      _count: true,
    }),
    prisma.analyticsEvent.groupBy({ by: ["name"], _count: true }),
    prisma.analyticsEvent.findMany({
      where: { createdAt: { gte: trendStart } },
      select: { name: true, createdAt: true },
    }),
    prisma.featureFlag.findMany({ orderBy: { key: "asc" } }),
    prisma.auditLog.findMany({ orderBy: { createdAt: "desc" }, take: 12 }),
  ]);

  type TrendPoint = {
    date: string;
    label: string;
    signups: number;
    jobs: number;
    applications: number;
    activity: number;
  };
  const dayMap = new Map<string, TrendPoint>(
    Array.from({ length: 14 }, (_, index) => {
      const date = new Date(trendStart);
      date.setDate(date.getDate() + index);
      return [
        dayKey(date),
        {
          date: dayKey(date),
          label: date.toLocaleDateString("en", { month: "short", day: "numeric" }),
          signups: 0,
          jobs: 0,
          applications: 0,
          activity: 0,
        },
      ] as [string, TrendPoint];
    }),
  );

  for (const row of users) {
    const item = dayMap.get(dayKey(row.createdAt));
    if (item) item.signups += 1;
  }
  for (const row of jobTrendRows) {
    const item = dayMap.get(dayKey(row.createdAt));
    if (item) item.jobs += 1;
  }
  for (const row of applicationTrendRows) {
    const item = dayMap.get(dayKey(row.createdAt));
    if (item) item.applications += 1;
  }
  for (const row of trendEvents) {
    const item = dayMap.get(dayKey(row.createdAt));
    if (item) item.activity += 1;
  }

  const trend = [...dayMap.values()];
  const succeededPayments = revenueByCurrency.reduce((sum, row) => sum + row._count, 0);
  const revenue = revenueByCurrency.map((row) => ({
    currency: row.currency,
    amountMinor: row._sum.amountMinor ?? 0,
    transactions: row._count,
  }));
  const eventBreakdown = events
    .map((event) => ({ name: event.name, count: event._count }))
    .sort((a, b) => b.count - a.count);
  const recentEventCounts = new Map<string, number>();
  for (const event of trendEvents) recentEventCounts.set(event.name, (recentEventCounts.get(event.name) ?? 0) + 1);
  const recentEventBreakdown = [...recentEventCounts]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count);
  const applicationBreakdown = applications
    .map((application) => ({ stage: application.stage, count: application._count }))
    .sort((a, b) => {
      const stageOrder = ["applied", "shortlisted", "interviewed", "hired", "rejected"];
      const aIndex = stageOrder.indexOf(a.stage);
      const bIndex = stageOrder.indexOf(b.stage);
      return (aIndex === -1 ? stageOrder.length : aIndex) - (bIndex === -1 ? stageOrder.length : bIndex);
    });
  const connectionBreakdown = connections
    .map((connection) => ({ status: connection.status, count: connection._count }))
    .sort((a, b) => b.count - a.count);

  return (
    <div className="admin-dashboard space-y-8">
      {query.accountUpdated === "1" ? (
        <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          Account status updated. Suspended and blocked users have been signed out.
        </p>
      ) : null}
      {query.reviewUpdated === "1" ? (
        <p role="status" className="rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-900">
          Payment review flag updated. The provider payment status was not changed.
        </p>
      ) : null}
      {query.refund === "success" || query.refund === "pending" ? (
        <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          {query.refund === "success" ? "Refund completed and recorded." : "Refund requested; Stripe is still processing it."}
        </p>
      ) : null}
      <section className="admin-dashboard-heading flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
        <div>
          <p className="text-sm font-medium text-teal-700">Raccoon · Operations</p>
          <h1 className="mt-1 flex flex-wrap items-center gap-2 text-3xl font-semibold tracking-tight">
            CTO <AdminGoldBadge />
          </h1>
          <p className="mt-2 text-sm text-slate-500">
            Marketplace performance and operational health · Updated <LocalizedTimestamp dateTime={now.toISOString()} />
          </p>
        </div>
        <div className="admin-dashboard-toolbar admin-screen-only flex flex-wrap items-center gap-2">
          <Link className="admin-action-button" href="/admin/departments">
            <DepartmentIcon /> Departments
          </Link>
          <AdminAnalytics
            metrics={{
              users: userCount,
              activeToday,
              activeMonth,
              jobs: jobCount,
              openJobs: openJobCount,
              jobViews: totalJobViews._sum.views ?? 0,
              applicationTotal: applicationCount,
              payments: paymentCount,
              successfulPayments: succeededPayments,
              eventTypes: eventBreakdown.length,
              trackedEvents: events.reduce((total, event) => total + event._count, 0),
            }}
            trend={trend}
            applications={applicationBreakdown}
            connections={connectionBreakdown}
            events={recentEventBreakdown}
            allEvents={eventBreakdown}
            revenue={revenue}
            accounts={users.map((item) => ({
              id: item.id,
              name: item.name,
              email: item.email,
              role: item.role,
              department: item.department ?? "",
              status: item.status,
              kycStatus: item.kycStatus,
              walletBalance: item.wallet?.balance ?? 0,
              walletCurrency: item.wallet?.currency ?? "",
              createdAt: item.createdAt.toISOString(),
              lastLoginAt: item.lastLoginAt?.toISOString() ?? "",
            }))}
            flags={flags.map((flag) => ({
              id: flag.id,
              key: flag.key,
              enabled: flag.enabled,
              payload: flag.payload,
            }))}
            audits={audits.map((row) => ({
              id: row.id,
              action: row.action,
              entity: row.entity,
              entityId: row.entityId ?? "",
              userId: row.userId ?? "",
              ip: row.ip ?? "",
              metadata: row.metadata,
              createdAt: row.createdAt.toISOString(),
            }))}
            payments={payments.map((payment) => ({
              id: payment.id,
              provider: payment.provider,
              providerRef: payment.providerRef ?? "",
              method: payment.method,
              status: payment.status,
              reviewStatus: payment.reviewStatus,
              amountMinor: payment.amountMinor,
              currency: payment.currency,
              userId: payment.userId,
              createdAt: payment.createdAt.toISOString(),
            }))}
            paymentCount={paymentCount}
            successfulPayments={succeededPayments}
            generatedAt={now.toISOString()}
          />
          <form action="/api/auth/logout" method="post">
            <button type="submit" className="admin-action-button">Sign out</button>
          </form>
        </div>
      </section>

      <nav className="admin-screen-only flex flex-wrap items-center gap-2" aria-label="Department workspaces">
        <span className="mr-1 text-sm font-semibold text-slate-500">Department workspaces</span>
        {DEPARTMENTS.map((department) => (
          <Link key={department.id} className="admin-action-button" href={`/admin/departments/${department.id}`}>
            {department.name}
          </Link>
        ))}
      </nav>

      <nav className="dashboard-section-nav admin-screen-only" aria-label="Platform dashboard sections">
        <Link href="#platform-metrics">Overview</Link>
        <Link href="#platform-analytics">Analytics</Link>
        <Link href="#platform-accounts">Accounts</Link>
        <Link href="#platform-controls">Controls &amp; audit</Link>
        <Link href="#platform-payments">Payments</Link>
        <Link href="#platform-site-settings">Site settings</Link>
      </nav>

      <section id="platform-metrics" aria-label="Platform metrics" className="dashboard-metrics-grid grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <MetricCard href="/admin/records?type=users" label="Total users" value={userCount.toLocaleString()} detail={`${activeToday} active today · View all`} icon="users" />
        <MetricCard href="/admin/records?type=active-users" label="Active in 30 days" value={activeMonth.toLocaleString()} detail="View active users" icon="activity" />
        <MetricCard href="/admin/records?type=open-jobs" label="Open jobs" value={openJobCount.toLocaleString()} detail={`${jobCount} jobs total · View open`} icon="briefcase" />
        <MetricCard href="/admin/records?type=top-jobs" label="Job post views" value={(totalJobViews._sum.views ?? 0).toLocaleString()} detail="Browse jobs by views" icon="activity" />
        <MetricCard href="/admin/records?type=applications" label="Applications" value={applicationCount.toLocaleString()} detail="View all applications" icon="layers" />
      </section>

      <section id="platform-analytics" aria-label="Platform analytics">
        <AdminAnalyticsCharts
          trend={trend}
          applications={applicationBreakdown}
          connections={connectionBreakdown}
          events={recentEventBreakdown}
          allEvents={eventBreakdown}
          revenue={revenue}
          paymentCount={paymentCount}
          successfulPayments={succeededPayments}
        />
      </section>

      <AdminSiteSettings initialPromo={promo} initialSocialLinks={socialLinks} />

      <section id="platform-accounts" aria-label="User accounts">
        <AdminUserAccounts
          accounts={users
            .filter((item) => item.role === "seeker" || item.role === "employer")
            .flatMap((item) =>
              item.role === "seeker" || item.role === "employer"
                ? [{
                    id: item.id,
                    name: item.name,
                    email: item.email,
                    role: item.role,
                    kycStatus: item.kycStatus,
                    status: item.status,
                    walletBalance: item.wallet?.balance ?? 0,
                    walletCurrency: item.wallet?.currency ?? "",
                  }]
                : [],
            )}
        />
      </section>

      <div id="platform-controls" className="admin-screen-only grid gap-5 xl:grid-cols-2">
        <Card>
          <div>
            <h2 className="font-semibold">Feature flags</h2>
            <p className="mt-1 text-sm text-slate-500">Control experimental platform features.</p>
          </div>
          <ul className="mt-4 divide-y divide-slate-100 text-sm">
            {flags.map((flag) => (
              <li key={flag.id} className="flex items-center justify-between py-3">
                <span className="font-medium">{flag.key}</span>
                <form action="/api/admin/flags" method="post">
                  <input type="hidden" name="key" value={flag.key} />
                  <input type="hidden" name="enabled" value={flag.enabled ? "0" : "1"} />
                  <button className="font-medium text-teal-700">{flag.enabled ? "On · Disable" : "Off · Enable"}</button>
                </form>
              </li>
            ))}
          </ul>
        </Card>
        <Card>
          <div>
            <h2 className="font-semibold">Recent audit activity</h2>
            <p className="mt-1 text-sm text-slate-500">Critical actions recorded for administrator review.</p>
          </div>
          <ul className="mt-4 divide-y divide-slate-100 text-sm">
            {audits.map((row) => (
              <li key={row.id} className="flex flex-wrap justify-between gap-2 py-3">
                <span className="audit-log-detail min-w-0 break-all text-xs">
                  <span className="font-semibold">{row.action}</span> · {row.entity}
                  {row.entityId ? <span className="ml-2 text-slate-500">{row.entityId}</span> : null}
                </span>
                <LocalizedTimestamp dateTime={row.createdAt.toISOString()} className="timestamp shrink-0 text-slate-500" />
              </li>
            ))}
            {audits.length === 0 ? <li className="py-4 text-slate-500">No audit activity yet.</li> : null}
          </ul>
        </Card>
      </div>

      <section id="platform-payments" className="admin-screen-only">
        <Card>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-semibold">Recent payments</h2>
              <p className="mt-1 text-sm text-slate-500">Payment result is separate from the administrative review flag.</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge>{paymentCount} total</Badge>
              <Link className="admin-action-button" href="/api/admin/payments/export">Export full ledger for Excel</Link>
            </div>
          </div>
          <div className="mt-4 flex flex-wrap gap-2" aria-label="Payment status breakdown">
            {paymentStatusRows.map((row) => (
              <span key={row.status} className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700">
                {row.status.replaceAll("_", " ")} · {row._count}
              </span>
            ))}
          </div>
          <div className="mt-4 overflow-x-auto text-sm">
            <table className="w-full text-left">
              <thead className="text-slate-500">
                <tr><th className="py-3 pr-4">Transaction ID</th><th className="pr-4">Provider</th><th className="pr-4">Method</th><th className="pr-4">Payment</th><th className="pr-4">Review flag</th><th className="pr-4">Amount</th><th className="text-right">Action</th></tr>
              </thead>
              <tbody>
                {payments.map((payment) => (
                  <tr key={payment.id} className="border-t border-white/10">
                    <td className="transaction-id max-w-48 truncate py-3 pr-4 text-xs" title={payment.providerRef ?? payment.id}>
                      {payment.providerRef ?? payment.id}
                    </td>
                    <td className="pr-4 capitalize">{payment.provider}</td>
                    <td className="pr-4 capitalize">{payment.method}</td>
                    <td className="pr-4 capitalize">{payment.status.replaceAll("_", " ")}</td>
                    <td className="pr-4">
                      <span className={payment.reviewStatus === "suspended" ? "font-semibold text-amber-700" : "text-slate-500"}>
                        {payment.reviewStatus === "suspended" ? "On hold" : "Clear"}
                      </span>
                    </td>
                    <td className="pr-4 font-medium">{payment.amountMinor.toLocaleString()} {payment.currency}</td>
                    <td className="text-right">
                      <div className="flex justify-end gap-3">
                        <form action="/api/admin/payments/review" method="post">
                          <input type="hidden" name="paymentId" value={payment.id} />
                          <input type="hidden" name="reviewStatus" value={payment.reviewStatus === "suspended" ? "clear" : "suspended"} />
                          <button className="font-medium text-amber-700 hover:text-amber-800">
                            {payment.reviewStatus === "suspended" ? "Release hold" : "Flag for review"}
                          </button>
                        </form>
                        {payment.status === "succeeded" || payment.status === "refund_pending" ? (
                          <form action="/api/admin/refund" method="post">
                            <input type="hidden" name="paymentId" value={payment.id} />
                            <Button type="submit" variant="ghost">
                              {payment.status === "refund_pending" ? "Retry / check refund" : "Refund"}
                            </Button>
                          </form>
                        ) : <span className="text-slate-400">—</span>}
                      </div>
                    </td>
                  </tr>
                ))}
                {payments.length === 0 ? <tr><td colSpan={7} className="py-6 text-center text-slate-500">No payments yet.</td></tr> : null}
              </tbody>
            </table>
          </div>
        </Card>
      </section>
    </div>
  );
}

function MetricCard({ href, label, value, detail, icon }: { href: string; label: string; value: string; detail: string; icon: string }) {
  return (
    <Link href={href} className="admin-metric-link group rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600">
    <Card className="metric-card h-full transition duration-150 group-hover:-translate-y-0.5 group-hover:border-sky-200 group-hover:shadow-md">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-slate-500">{label}</p>
          <p className="mt-3 text-3xl font-semibold tracking-tight">{value}</p>
          <p className="mt-2 text-xs text-slate-500">{detail}</p>
        </div>
        <span className="metric-icon" aria-hidden="true">{metricIcon(icon)}</span>
      </div>
    </Card>
    </Link>
  );
}

function DepartmentIcon() {
  return <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" className="h-4 w-4"><path d="M3 17h14M5 17V6l5-3 5 3v11M8 8h.01M12 8h.01M8 11h.01M12 11h.01M9 17v-3h2v3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}

function metricIcon(name: string) {
  const paths: Record<string, string> = {
    users: "M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2m16 0v-2a4 4 0 0 0-3-3.87M14 3.13a4 4 0 0 1 0 7.75M10 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z",
    activity: "M22 12h-4l-3 9L9 3l-3 9H2",
    briefcase: "M10 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m4 0H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2ZM2 12h20",
    layers: "m12 2 9 5-9 5-9-5 9-5Zm-9 10 9 5 9-5M3 17l9 5 9-5",
  };
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className="h-5 w-5"><path d={paths[name]} strokeLinecap="round" strokeLinejoin="round" /></svg>;
}

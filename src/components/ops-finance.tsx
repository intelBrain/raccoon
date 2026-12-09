import Link from "next/link";
import { AdminEmpty, AdminFlash, AdminPager, AdminTable, StatusPill } from "@/components/admin-ui";
import { MoneyDesk } from "@/components/money-desk";
import { OpsConfirm, OpsMetrics, OpsShell } from "@/components/ops-shell";
import { oneParam, pageWindow, parsePage, safeFlash } from "@/lib/admin-control";
import { prisma } from "@/lib/db";
import { opsQuery, opsRange } from "@/lib/ops-board";
import { formatProjectMoney } from "@/lib/project-loop";
import { XAnalytics } from "@/components/x-analytics";
import { dailyTrend, metricFromSeries, trendWindowStart } from "@/lib/x-analytics";

const PATH = "/admin/departments/finance";

function tone(status: string): "good" | "pending" | "issue" | "neutral" {
  if (status === "succeeded" || status === "released") return "good";
  if (status === "failed") return "issue";
  if (status === "refunded") return "neutral";
  return "pending";
}

export async function FinanceDashboard({
  name,
  viewerDepartment,
  query,
}: {
  name: string;
  viewerDepartment: string | null;
  query: Record<string, string | string[] | undefined>;
}) {
  const q = oneParam(query.q).slice(0, 120);
  const status = oneParam(query.status);
  const currency = oneParam(query.currency).toUpperCase().slice(0, 3);
  const kind = oneParam(query.kind);
  const { range, start, end } = opsRange(oneParam(query.range) || undefined);
  const page = parsePage(query.page);
  const sort = oneParam(query.sort) === "amountMinor" ? "amountMinor" : "createdAt";
  const dir = oneParam(query.dir) === "asc" ? "asc" : "desc";
  const current = { q, status, currency, kind, range, sort, dir };
  const createdAt = { gte: start, lte: end };
  const currencyFilter = /^[A-Z]{3}$/.test(currency) ? currency : undefined;
  const paymentWhere = {
    createdAt,
    ...(status ? { status } : {}),
    ...(currencyFilter ? { currency: currencyFilter } : {}),
    ...(q ? { OR: [{ id: q }, { providerRef: { contains: q } }, { user: { email: { contains: q } } }, { user: { name: { contains: q } } }] } : {}),
  };
  const escrowWhere = {
    createdAt,
    ...(status ? { status } : {}),
    ...(currencyFilter ? { currency: currencyFilter } : {}),
    ...(q ? { OR: [{ id: q }, { providerRef: { contains: q } }, { employer: { email: { contains: q } } }, { project: { title: { contains: q } } }] } : {}),
  };
  const stuckBefore = new Date(end.getTime() - 48 * 60 * 60 * 1000);
  const trendStart = trendWindowStart(14, end);
  const [feeGroups, releaseGroups, heldGroups, failedPayments, failedEscrows, stuckPayments, paymentCount, escrowCount, recentPayments] = await Promise.all([
    prisma.payment.groupBy({ by: ["currency"], where: { status: "succeeded", createdAt }, _sum: { amountMinor: true }, _count: true }),
    prisma.projectEscrow.groupBy({ by: ["currency"], where: { status: "released", releasedAt: createdAt }, _sum: { amountMinor: true }, _count: true }),
    prisma.projectEscrow.groupBy({ by: ["currency"], where: { status: "held" }, _sum: { amountMinor: true }, _count: true }),
    prisma.payment.count({ where: { status: "failed", opsResolvedAt: null } }),
    prisma.projectEscrow.count({ where: { status: "failed", opsResolvedAt: null } }),
    prisma.payment.count({ where: { status: "pending", createdAt: { lte: stuckBefore }, opsResolvedAt: null } }),
    kind === "escrow" ? Promise.resolve(0) : prisma.payment.count({ where: paymentWhere }),
    kind === "fee" ? Promise.resolve(0) : prisma.projectEscrow.count({ where: escrowWhere }),
    prisma.payment.findMany({ where: { createdAt: { gte: trendStart, lte: end } }, select: { createdAt: true, status: true } }),
  ]);
  const paymentWindow = pageWindow(page, paymentCount);
  const [pagedPayments, escrows] = await Promise.all([
    kind === "escrow" ? Promise.resolve([]) : prisma.payment.findMany({
      where: paymentWhere,
      select: { id: true, createdAt: true, status: true, currency: true, amountMinor: true, provider: true, providerRef: true, user: { select: { name: true, email: true } } },
      orderBy: { [sort]: dir },
      skip: paymentWindow.skip,
      take: 25,
    }),
    kind === "fee" ? Promise.resolve([]) : prisma.projectEscrow.findMany({
      where: escrowWhere,
      select: { id: true, createdAt: true, status: true, currency: true, amountMinor: true, providerRef: true, releasedAt: true, project: { select: { title: true } }, employer: { select: { name: true, email: true } } },
      orderBy: { createdAt: dir },
      take: 25,
    }),
  ]);
  const paymentTrend = dailyTrend(recentPayments.map((row) => row.createdAt), 14, end);
  const paidTrend = dailyTrend(recentPayments.filter((row) => row.status === "succeeded").map((row) => row.createdAt), 14, end);
  const money = (rows: Array<{ currency: string; _sum: { amountMinor: number | null }; _count: number }>) => rows.length
    ? rows.map((row) => `${formatProjectMoney(row._sum.amountMinor ?? 0, row.currency)} · ${row._count}`).join(" · ")
    : "None";
  const confirm = oneParam(query.confirm);
  const confirmId = oneParam(query.id);
  const confirmKind = oneParam(query.alertKind) === "escrow" ? "escrow" : "payment";

  return (
    <OpsShell
      role={viewerDepartment ? "Finance" : "Platform Admin · Finance"}
      name={name}
      action={PATH}
      query={q}
      preserve={{ status, currency, kind, range }}
      placeholder="Name, email, id, or reference"
      sections={[
        { href: "#money-desk", label: "Payments" },
        { href: "#finance-analytics", label: "Analytics" },
        { href: "#finance-summary", label: "Summary" },
        { href: "#finance-transactions", label: "Transactions" },
        { href: "#finance-escrow", label: "Escrow" },
        { href: "#finance-alerts", label: "Alerts" },
      ]}
    >
      <AdminFlash notice={safeFlash(oneParam(query.notice))} error={safeFlash(oneParam(query.error))} />
      {confirm === "resolve-alert" && confirmId ? (
        <OpsConfirm
          action="/api/admin/departments/finance/ops"
          cancelHref={PATH}
          fields={{ action: "resolve-alert", kind: confirmKind, id: confirmId }}
          consequence={confirmKind === "escrow"
            ? "This closes the escrow alert. The escrow status and amount stay the same, and no payout is sent."
            : "This closes the payment alert. The payment status and amount stay the same, and the provider is not contacted."}
        />
      ) : null}
      <MoneyDesk action="/api/admin/departments/finance/ops" pagePath={PATH} query={query} />
      <section id="finance-analytics" className="ops-section">
        <XAnalytics
          title="Payment plane"
          rangeLabel="Last 14 days"
          chartId="finance-analytics-chart"
          points={paymentTrend.map((point) => point.label)}
          metrics={[
            metricFromSeries("payments", "Payments", paymentTrend),
            metricFromSeries("succeeded", "Successful payments", paidTrend),
          ]}
        />
      </section>
      <section id="finance-summary" className="ops-section">
        <div className="ops-section-head">
          <h1>Finance</h1>
          <form action={PATH} method="get" className="ops-filters">
            {q ? <input type="hidden" name="q" value={q} /> : null}
            <label>Period<select name="range" defaultValue={range}><option value="day">Day</option><option value="week">Week</option><option value="month">Month</option><option value="all">All</option></select></label>
            <button type="submit">Apply</button>
            <a href={`/api/admin/departments/finance/export?range=${range}`}>Export CSV</a>
          </form>
        </div>
        <OpsMetrics items={[
          { label: "Platform fees", value: money(feeGroups), detail: "Succeeded Direct Connect and other payments" },
          { label: "Released project payments", value: money(releaseGroups), detail: "Escrow released in this period" },
          { label: "Held escrow", value: money(heldGroups), detail: "Waiting for release" },
          { label: "Alerts", value: String(failedPayments + failedEscrows + stuckPayments), detail: "Failed, or pending more than 48 hours", tone: failedPayments + failedEscrows + stuckPayments ? "issue" : "good" },
        ]} />
      </section>
      <section id="finance-transactions" className="ops-section">
        <div className="ops-section-head">
          <h2>Transactions</h2>
          <form action={PATH} method="get" className="ops-filters">
            <input type="hidden" name="range" value={range} />
            <label>Status<select name="status" defaultValue={status}><option value="">Any</option><option>succeeded</option><option>pending</option><option>failed</option><option>refunded</option><option>held</option><option>released</option></select></label>
            <label>Type<select name="kind" defaultValue={kind}><option value="">Fees and escrow</option><option value="fee">Fees</option><option value="escrow">Escrow</option></select></label>
            <label>Currency<input name="currency" defaultValue={currency} maxLength={3} placeholder="USD" /></label>
            <button type="submit">Filter</button>
            <Link className="fl-quiet" href={opsQuery(PATH, current, { sort: "createdAt", dir: sort === "createdAt" && dir === "desc" ? "asc" : "desc", page: null })}>Date{sort === "createdAt" ? (dir === "asc" ? " ↑" : " ↓") : ""}</Link>
            <Link className="fl-quiet" href={opsQuery(PATH, current, { sort: "amountMinor", dir: sort === "amountMinor" && dir === "desc" ? "asc" : "desc", page: null })}>Amount{sort === "amountMinor" ? (dir === "asc" ? " ↑" : " ↓") : ""}</Link>
          </form>
        </div>
        <p className="ops-note">Refunded and failed rows are the refund queue. A separate chargeback status is not recorded.</p>
        {kind !== "escrow" ? (
          pagedPayments.length === 0 ? <AdminEmpty>No fee payments in this period.</AdminEmpty> : (
            <AdminTable>
              <thead><tr><th>When</th><th>User</th><th>Status</th><th>Reference</th><th>Amount</th><th></th></tr></thead>
              <tbody>
                {pagedPayments.map((row) => (
                  <tr key={row.id}>
                    <td>{row.createdAt.toLocaleString()}</td>
                    <td>{row.user.name}<span className="ops-muted">{row.user.email}</span></td>
                    <td><StatusPill tone={tone(row.status)}>{row.status}</StatusPill></td>
                    <td>{row.providerRef || row.provider}</td>
                    <td>{formatProjectMoney(row.amountMinor, row.currency)}</td>
                    <td>{row.status === "failed" || row.status === "pending" ? <Link href={opsQuery(PATH, {}, { confirm: "resolve-alert", alertKind: "payment", id: row.id })}>Close alert</Link> : null}</td>
                  </tr>
                ))}
              </tbody>
            </AdminTable>
          )
        ) : null}
        {kind !== "escrow" ? (
          <AdminPager label="Fee payments" {...paymentWindow} total={paymentCount} previousHref={paymentWindow.page > 1 ? opsQuery(PATH, current, { page: String(paymentWindow.page - 1) }) : null} nextHref={paymentWindow.page < paymentWindow.pages ? opsQuery(PATH, current, { page: String(paymentWindow.page + 1) }) : null} />
        ) : null}
      </section>
      <section id="finance-escrow" className="ops-section">
        <h2>Escrow and talent payouts</h2>
        <p className="ops-note">A payout is an escrow release on the project record. This list does not send a new bank transfer.</p>
        {kind === "fee" || escrows.length === 0 ? <AdminEmpty>No escrow records in this period.</AdminEmpty> : (
          <AdminTable>
            <thead><tr><th>When</th><th>Project</th><th>Payer</th><th>Status</th><th>Amount</th><th></th></tr></thead>
            <tbody>
              {escrows.map((row) => (
                <tr key={row.id}>
                  <td>{(row.releasedAt ?? row.createdAt).toLocaleString()}</td>
                  <td>{row.project.title}</td>
                  <td>{row.employer.name}<span className="ops-muted">{row.employer.email}</span></td>
                  <td><StatusPill tone={tone(row.status)}>{row.status}</StatusPill></td>
                  <td>{formatProjectMoney(row.amountMinor, row.currency)}</td>
                  <td>{row.status === "failed" ? <Link href={opsQuery(PATH, {}, { confirm: "resolve-alert", alertKind: "escrow", id: row.id })}>Close alert</Link> : null}</td>
                </tr>
              ))}
            </tbody>
          </AdminTable>
        )}
        <p className="ops-muted">{escrowCount.toLocaleString()} escrow records match.</p>
      </section>
      <section id="finance-alerts" className="ops-section">
        <h2>Failed or stuck</h2>
        <OpsMetrics items={[
          { label: "Failed payments", value: failedPayments.toLocaleString(), tone: failedPayments ? "issue" : "good" },
          { label: "Failed escrow", value: failedEscrows.toLocaleString(), tone: failedEscrows ? "issue" : "good" },
          { label: "Pending over 48 hours", value: stuckPayments.toLocaleString(), tone: stuckPayments ? "pending" : "good" },
        ]} />
      </section>
    </OpsShell>
  );
}

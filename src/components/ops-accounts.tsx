import Link from "next/link";
import { AdminEmpty, AdminFlash, AdminTable, StatusPill } from "@/components/admin-ui";
import { MoneyDesk } from "@/components/money-desk";
import { OpsConfirm, OpsShell } from "@/components/ops-shell";
import { oneParam, safeFlash } from "@/lib/admin-control";
import { prisma } from "@/lib/db";
import { opsQuery, opsRange } from "@/lib/ops-board";
import { formatProjectMoney } from "@/lib/project-loop";
import { XAnalytics } from "@/components/x-analytics";
import { TREND_YEAR_DAYS, dailyTrend, metricFromSeries, trendWindowStart } from "@/lib/x-analytics";

const PATH = "/admin/departments/accounting";

export async function AccountsDashboard({
  name,
  query,
}: {
  name: string;
  viewerDepartment: string | null;
  query: Record<string, string | string[] | undefined>;
}) {
  const q = oneParam(query.q).slice(0, 120);
  const userId = oneParam(query.user);
  const { range } = opsRange(oneParam(query.range) || undefined);
  const confirm = oneParam(query.confirm);
  const accounts = q ? await prisma.user.findMany({
    where: {
      deletedAt: null,
      role: { in: ["seeker", "employer"] },
      OR: [{ email: { contains: q } }, { name: { contains: q } }, { id: q }, { accountCode: q }],
    },
    select: { id: true, accountCode: true, name: true, email: true, role: true, status: true },
    orderBy: { createdAt: "desc" },
    take: 20,
  }) : [];
  const selected = userId ? await prisma.user.findFirst({
    where: { id: userId, deletedAt: null, role: { in: ["seeker", "employer"] } },
    select: {
      id: true, accountCode: true, name: true, email: true, role: true, status: true,
      wallet: { select: { id: true, balance: true, currency: true, ledger: { orderBy: { createdAt: "desc" }, take: 8 } } },
      subscriptions: { select: { id: true, plan: true, status: true, renewsAt: true }, orderBy: { createdAt: "desc" }, take: 5 },
      payments: {
        orderBy: { createdAt: "desc" },
        take: 20,
        select: { id: true, createdAt: true, status: true, reviewStatus: true, amountMinor: true, currency: true, provider: true, providerRef: true },
      },
    },
  }) : null;
  const flagged = await prisma.payment.findMany({
    where: { OR: [{ status: "failed" }, { reviewStatus: "suspended" }] },
    select: { id: true, status: true, reviewStatus: true, amountMinor: true, currency: true, user: { select: { id: true, name: true, email: true } } },
    orderBy: { createdAt: "desc" },
    take: 12,
  });
  const trendStart = trendWindowStart(TREND_YEAR_DAYS);
  const recentPayments = await prisma.payment.findMany({
    where: { createdAt: { gte: trendStart } },
    select: { createdAt: true, status: true, reviewStatus: true },
  });
  const paymentTrend = dailyTrend(recentPayments.map((row) => row.createdAt), TREND_YEAR_DAYS);
  const flaggedTrend = dailyTrend(recentPayments.filter((row) => row.status === "failed" || row.reviewStatus === "suspended").map((row) => row.createdAt), TREND_YEAR_DAYS);
  const invoices = await prisma.auditLog.findMany({
    where: { action: "accounts.invoice.issued" },
    orderBy: { createdAt: "desc" },
    take: 12,
    select: { id: true, createdAt: true, entityId: true, metadata: true },
  });

  return (
    <OpsShell
      role="Accounts"
      name={name}
      action={PATH}
      query={q}
      preserve={{ range }}
      placeholder="Search a user by name, email, or id"
      sections={[
        { href: "#money-desk", label: "Payments" },
        { href: "#accounts-analytics", label: "Analytics" },
        { href: "#accounts-search", label: "Accounts" },
        { href: "#accounts-detail", label: "Account" },
        { href: "#accounts-flagged", label: "Flagged" },
        { href: "#accounts-invoices", label: "Invoices" },
      ]}
    >
      <AdminFlash notice={safeFlash(oneParam(query.notice))} error={safeFlash(oneParam(query.error))} />
      {confirm === "adjust" && selected ? (
        <OpsConfirm
          action="/api/admin/departments/accounting/ops"
          cancelHref={opsQuery(PATH, { user: selected.id, q }, {})}
          fields={{ action: "adjust", userId: selected.id, amount: oneParam(query.amount), direction: oneParam(query.direction) === "debit" ? "debit" : "credit" }}
          consequence={`This ${oneParam(query.direction) === "debit" ? "debits" : "credits"} ${formatProjectMoney(Number(oneParam(query.amount)) || 0, selected.wallet?.currency ?? "USD")} on ${selected.email}. A debit larger than the balance is rejected. The provider is not contacted.`}
        />
      ) : null}
      {confirm === "invoice" && selected ? (
        <OpsConfirm
          action="/api/admin/departments/accounting/ops"
          cancelHref={opsQuery(PATH, { user: selected.id, q }, {})}
          fields={{ action: "invoice", userId: selected.id, paymentId: oneParam(query.paymentId) }}
          consequence="This writes an invoice record to the audit log for the selected payment. It does not create a new charge."
        />
      ) : null}
      {confirm === "flag" && selected ? (
        <OpsConfirm
          action="/api/admin/departments/accounting/ops"
          cancelHref={opsQuery(PATH, { user: selected.id, q }, {})}
          fields={{ action: "flag", userId: selected.id, paymentId: oneParam(query.paymentId), flagged: oneParam(query.flagged) === "0" ? "0" : "1" }}
          consequence="This changes only the billing review flag. The payment status and amount stay the same."
        />
      ) : null}
      <MoneyDesk action="/api/admin/departments/accounting/ops" pagePath={PATH} query={query} />
      <section id="accounts-analytics" className="ops-section">
        <XAnalytics
          title="Account plane"
          rangeLabel="Last 14 days"
          chartId="accounts-analytics-chart"
          points={paymentTrend.map((point) => point.label)}
          metrics={[
            metricFromSeries("payments", "Payments", paymentTrend),
            metricFromSeries("flagged", "Flagged or failed", flaggedTrend),
          ]}
        />
      </section>
      <section id="accounts-search" className="ops-section">
        <div className="ops-section-head">
          <h1>Accounts</h1>
          <a href={`/api/admin/departments/accounting/export?range=${range}${selected ? `&user=${selected.id}` : ""}`}>Export CSV</a>
        </div>
        <p className="ops-note">Search first. Open a user to see payments, the wallet ledger, and invoice records.</p>
        {q && accounts.length === 0 ? <AdminEmpty>No accounts match that search.</AdminEmpty> : null}
        {accounts.length > 0 ? (
          <AdminTable>
            <thead><tr><th>Account</th><th>Role</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {accounts.map((account) => (
                <tr key={account.id}>
                  <td>{account.name}<span className="ops-muted">{account.email}</span>{account.accountCode ? <span className="account-id">{account.accountCode}</span> : null}</td>
                  <td>{account.role}</td>
                  <td><StatusPill tone={account.status === "active" ? "good" : "issue"}>{account.status}</StatusPill></td>
                  <td><Link href={opsQuery(PATH, { q, range }, { user: account.id })}>Open</Link></td>
                </tr>
              ))}
            </tbody>
          </AdminTable>
        ) : null}
      </section>
      <section id="accounts-detail" className={`ops-section${selected ? " ops-split" : ""}`}>
        {!selected ? <AdminEmpty>Select an account to see billing detail.</AdminEmpty> : (
          <>
            <div>
              <h2>{selected.name}</h2>
              <p className="ops-note">{selected.email} · {selected.role} · {selected.status}{selected.accountCode ? ` · Account ID ${selected.accountCode}` : ""}</p>
              <p className="ops-note">Wallet {selected.wallet ? formatProjectMoney(selected.wallet.balance, selected.wallet.currency) : "none"}</p>
              <h3>Payments</h3>
              {selected.payments.length === 0 ? <AdminEmpty>No payments.</AdminEmpty> : (
                <AdminTable>
                  <thead><tr><th>When</th><th>Status</th><th>Reference</th><th>Amount</th><th></th></tr></thead>
                  <tbody>
                    {selected.payments.map((payment) => (
                      <tr key={payment.id}>
                        <td>{payment.createdAt.toLocaleDateString()}</td>
                        <td><StatusPill tone={payment.reviewStatus === "suspended" || payment.status === "failed" ? "issue" : payment.status === "succeeded" ? "good" : "pending"}>{payment.reviewStatus === "suspended" ? "flagged" : payment.status}</StatusPill></td>
                        <td>{payment.providerRef || payment.provider}</td>
                        <td>{formatProjectMoney(payment.amountMinor, payment.currency)}</td>
                        <td>
                          <Link href={opsQuery(PATH, { q, user: selected.id }, { confirm: "invoice", paymentId: payment.id })}>Invoice</Link>
                          {" · "}
                          <Link href={opsQuery(PATH, { q, user: selected.id }, { confirm: "flag", paymentId: payment.id, flagged: payment.reviewStatus === "suspended" ? "0" : "1" })}>{payment.reviewStatus === "suspended" ? "Clear flag" : "Flag"}</Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </AdminTable>
              )}
              <h3>Ledger</h3>
              {selected.wallet?.ledger.length ? (
                <ul className="ops-list">
                  {selected.wallet.ledger.map((entry) => (
                    <li key={entry.id}><span>{entry.kind}</span><span>{entry.amount.toLocaleString()} {selected.wallet?.currency}</span><span className="ops-muted">{entry.reference || ""}</span></li>
                  ))}
                </ul>
              ) : <AdminEmpty>No ledger lines.</AdminEmpty>}
              <h3>Fee status</h3>
              {selected.subscriptions.length === 0 ? <p className="ops-note">No subscription is recorded. Direct Connect fees appear in the payment list.</p> : (
                <ul className="ops-list">
                  {selected.subscriptions.map((item) => <li key={item.id}><span>{item.plan}</span><span>{item.status}</span><span>{item.renewsAt ? item.renewsAt.toLocaleDateString() : "No renewal date"}</span></li>)}
                </ul>
              )}
            </div>
            <aside className="ops-aside" aria-label="Manual adjustment">
              <h3>Manual adjustment</h3>
              <p className="ops-note">Amount is in minor units for {selected.wallet?.currency ?? "the wallet currency"}. 100 is 1.00.</p>
              <form action={PATH} method="get" className="ops-stack">
                <input type="hidden" name="q" value={q} />
                <input type="hidden" name="user" value={selected.id} />
                <input type="hidden" name="confirm" value="adjust" />
                <label>Direction<select name="direction" defaultValue="credit"><option value="credit">Credit</option><option value="debit">Debit</option></select></label>
                <label>Minor units<input name="amount" inputMode="numeric" required pattern="[0-9]+" /></label>
                <button type="submit">Review adjustment</button>
              </form>
            </aside>
          </>
        )}
      </section>
      <section id="accounts-flagged" className="ops-section">
        <h2>Flagged billing</h2>
        {flagged.length === 0 ? <AdminEmpty>No failed or flagged payments.</AdminEmpty> : (
          <AdminTable>
            <thead><tr><th>Account</th><th>Status</th><th>Amount</th><th></th></tr></thead>
            <tbody>
              {flagged.map((row) => (
                <tr key={row.id}>
                  <td>{row.user.name}<span className="ops-muted">{row.user.email}</span></td>
                  <td>{row.reviewStatus === "suspended" ? "flagged" : row.status}</td>
                  <td>{formatProjectMoney(row.amountMinor, row.currency)}</td>
                  <td><Link href={opsQuery(PATH, { q: row.user.email }, { user: row.user.id })}>Open</Link></td>
                </tr>
              ))}
            </tbody>
          </AdminTable>
        )}
      </section>
      <section id="accounts-invoices" className="ops-section">
        <h2>Invoice records</h2>
        <p className="ops-note">Match a provider reference from the payment row. Issuing an invoice records the payment; it does not call the provider.</p>
        {invoices.length === 0 ? <AdminEmpty>No invoice records yet.</AdminEmpty> : (
          <ul className="ops-list">
            {invoices.map((row) => <li key={row.id}><span>{row.createdAt.toLocaleString()}</span><span>{row.entityId}</span><span className="ops-muted">{row.metadata.slice(0, 180)}</span></li>)}
          </ul>
        )}
      </section>
    </OpsShell>
  );
}

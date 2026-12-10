import Link from "next/link";
import { ExcelExport } from "@/components/excel-export";
import type { Prisma } from "@prisma/client";
import { AdminEmpty, AdminFlash, AdminPager, AdminTable, ConfirmPost, SortLink, StatusPill, shortDate } from "@/components/admin-ui";
import { ADMIN_PAGE_SIZE, addRevenue, adminHref, adminMoneyLabel, endOfFilterDate, oneParam, pageWindow, parseFilterAmountMinor, parseFilterDate, parsePage, parseSortDir, safeFlash, sortToggle } from "@/lib/admin-control";
import { getPayoutCurrencies } from "@/lib/admin-actions";
import { prisma } from "@/lib/db";
import { formatProjectMoney } from "@/lib/project-loop";
import { MoneyDesk } from "@/components/money-desk";
import { destinationLabel, ESCROW_RAILS, escrowRailLabel, isEscrowRail, readEscrowMoney, type EscrowDestination } from "@/lib/escrow-rails";
import { parseJson } from "@/lib/json";

export const dynamic = "force-dynamic";

const SORTS = ["createdAt", "amountMinor", "status", "currency"] as const;
type MoneySort = (typeof SORTS)[number];

function paymentStatusFilter(status: string): Prisma.StringFilter | string | undefined {
  if (status === "pending") return { in: ["pending", "refund_pending"] };
  if (status === "completed") return "succeeded";
  if (status === "refunded" || status === "failed") return status;
  if (status === "awaiting" || status === "held" || status === "released") return "__none__";
  return undefined;
}

function escrowStatusFilter(status: string): string | undefined {
  if (status === "awaiting") return "awaiting_payment";
  if (status === "held" || status === "released" || status === "refunded" || status === "failed") return status;
  if (status === "pending" || status === "completed") return "__none__";
  return undefined;
}

export default async function AdminPaymentsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = await searchParams;
  const q = oneParam(query.q);
  const type = oneParam(query.type);
  const status = oneParam(query.status);
  const from = oneParam(query.from);
  const to = oneParam(query.to);
  const min = parseFilterAmountMinor(oneParam(query.min));
  const max = parseFilterAmountMinor(oneParam(query.max));
  const confirm = oneParam(query.confirm);
  const recordId = oneParam(query.id);
  const kind = oneParam(query.kind);
  const createdAt = {
    ...(parseFilterDate(from) ? { gte: parseFilterDate(from) ?? undefined } : {}),
    ...(endOfFilterDate(to) ? { lt: endOfFilterDate(to) ?? undefined } : {}),
  };
  const amount = {
    ...(min !== null ? { gte: min } : {}),
    ...(max !== null ? { lte: max } : {}),
  };
  const userFilter: Prisma.PaymentWhereInput[] | undefined = q ? [{
    OR: [
      { userId: q },
      { user: { email: { contains: q } } },
      { user: { name: { contains: q } } },
      { id: q },
    ],
  }] : undefined;
  const paymentWhere: Prisma.PaymentWhereInput = {
    ...(paymentStatusFilter(status) ? { status: paymentStatusFilter(status) } : {}),
    ...(createdAt.gte || createdAt.lt ? { createdAt } : {}),
    ...(amount.gte !== undefined || amount.lte !== undefined ? { amountMinor: amount } : {}),
    ...(userFilter ? { AND: userFilter } : {}),
  };
  const escrowWhere: Prisma.ProjectEscrowWhereInput = {
    ...(escrowStatusFilter(status) ? { status: escrowStatusFilter(status) } : {}),
    ...(createdAt.gte || createdAt.lt ? { createdAt } : {}),
    ...(amount.gte !== undefined || amount.lte !== undefined ? { amountMinor: amount } : {}),
    ...(q ? { OR: [
      { id: q },
      { employerId: q },
      { employer: { email: { contains: q } } },
      { employer: { name: { contains: q } } },
      { project: { title: { contains: q } } },
    ] } : {}),
  };
  const showPayments = type !== "escrow";
  const showEscrow = type !== "payment";
  const paymentSort: MoneySort = SORTS.includes(oneParam(query.sort) as MoneySort) ? oneParam(query.sort) as MoneySort : "createdAt";
  const paymentDir = parseSortDir(query.dir);
  const escrowSort: MoneySort = SORTS.includes(oneParam(query.esort) as MoneySort) ? oneParam(query.esort) as MoneySort : "createdAt";
  const escrowDir = parseSortDir(query.edir);
  const [currencies, succeededGroups, releasedGroups, paymentTotal, escrowTotal, confirmPayment, confirmEscrow] = await Promise.all([
    getPayoutCurrencies(),
    prisma.payment.groupBy({ by: ["currency"], where: { status: "succeeded" }, _sum: { amountMinor: true } }),
    prisma.projectEscrow.groupBy({ by: ["currency"], where: { status: "released" }, _sum: { amountMinor: true } }),
    showPayments ? prisma.payment.count({ where: paymentWhere }) : Promise.resolve(0),
    showEscrow ? prisma.projectEscrow.count({ where: escrowWhere }) : Promise.resolve(0),
    confirm && kind === "payment" && recordId ? prisma.payment.findUnique({ where: { id: recordId }, select: { id: true, status: true, amountMinor: true, currency: true, opsResolvedAt: true } }) : Promise.resolve(null),
    confirm && kind === "escrow" && recordId ? prisma.projectEscrow.findUnique({
      where: { id: recordId },
      select: {
        id: true, status: true, amountMinor: true, currency: true, releaseSource: true, opsResolvedAt: true,
        employer: { select: { attributes: true } },
        project: { select: { title: true, employerCompletedAt: true, seekerCompletedAt: true, acceptedSeeker: { select: { name: true, attributes: true } } } },
      },
    }) : Promise.resolve(null),
  ]);
  const paymentWindow = pageWindow(parsePage(query.page), paymentTotal);
  const escrowWindow = pageWindow(parsePage(query.epage), escrowTotal);
  const [payments, escrows] = await Promise.all([
    showPayments ? prisma.payment.findMany({
      where: paymentWhere,
      orderBy: { [paymentSort]: paymentDir },
      skip: paymentWindow.skip,
      take: ADMIN_PAGE_SIZE,
      select: { id: true, status: true, amountMinor: true, currency: true, provider: true, createdAt: true, opsResolvedAt: true, user: { select: { id: true, name: true, email: true } } },
    }) : Promise.resolve([]),
    showEscrow ? prisma.projectEscrow.findMany({
      where: escrowWhere,
      orderBy: { [escrowSort]: escrowDir },
      skip: escrowWindow.skip,
      take: ADMIN_PAGE_SIZE,
      select: {
        id: true, status: true, amountMinor: true, currency: true, releaseSource: true, createdAt: true, opsResolvedAt: true,
        project: { select: { id: true, title: true, employerCompletedAt: true, seekerCompletedAt: true } },
        employer: { select: { id: true, name: true } },
      },
    }) : Promise.resolve([]),
  ]);
  const [waitingFees, platformHolds, incomingEscrow] = await Promise.all([
    prisma.connection.findMany({
      where: { status: "awaiting_confirmation", paidAt: { not: null } },
      orderBy: { paidAt: "desc" },
      take: 12,
      select: {
        id: true, feeMinor: true, currency: true,
        seeker: { select: { name: true } },
        job: { select: { title: true } },
        project: { select: { title: true } },
        payment: { select: { method: true } },
      },
    }),
    prisma.connection.groupBy({ by: ["currency"], where: { status: "held" }, _sum: { feeMinor: true } }),
    prisma.projectEscrow.findMany({
      where: { status: "awaiting_payment", provider: { in: [...ESCROW_RAILS] } },
      orderBy: { updatedAt: "desc" },
      take: 12,
      select: {
        id: true, amountMinor: true, currency: true, provider: true, metadataJson: true,
        employer: { select: { name: true } },
        project: { select: { title: true } },
      },
    }),
  ]);
  const revenue = addRevenue([
    ...succeededGroups.map((row) => ({ currency: row.currency, amountMinor: row._sum.amountMinor ?? 0 })),
    ...releasedGroups.map((row) => ({ currency: row.currency, amountMinor: row._sum.amountMinor ?? 0 })),
  ]);
  const current = {
    q, type, status, from, to, min: oneParam(query.min), max: oneParam(query.max),
    sort: paymentSort, dir: paymentDir, page: String(paymentWindow.page),
    esort: escrowSort, edir: escrowDir, epage: String(escrowWindow.page),
  };
  const returnTo = adminHref("/admin/payments", current, {});
  const allowList = new Set(currencies);
  const bothMarks = Boolean(confirmEscrow?.project.employerCompletedAt && confirmEscrow?.project.seekerCompletedAt);

  return (
    <div className="admin-page">
      <header className="admin-page-head">
        <h1>Payments</h1>
        <p>Direct Connect fees are confirmed here, then the talent releases them into the platform account. Project escrow is released to the talent after the work is delivered.</p>
        <div className="report-export-row">
          <a className="admin-action-button" href="/api/reports/payments?format=pdf" download>Export PDF</a>
          <ExcelExport scope="payments" appearance="admin" />
        </div>
      </header>
      <AdminFlash notice={safeFlash(oneParam(query.notice))} error={safeFlash(oneParam(query.error))} />
      <MoneyDesk action="/api/admin/control" pagePath="/admin/payments" returnTo="/admin/payments" query={query} />
      <section className="admin-panel">
        <h2>Platform account</h2>
        <p className="admin-note">Direct Connect fees the talent has released. Project pay is not included.</p>
        {platformHolds.length === 0 ? <AdminEmpty>No released Direct Connect fees yet.</AdminEmpty> : (
          <ul className="admin-revenue">{platformHolds.map((row) => <li key={row.currency}>{formatProjectMoney(row._sum.feeMinor ?? 0, row.currency)}</li>)}</ul>
        )}
      </section>
      <section className="admin-panel">
        <h2>Fees waiting for confirmation</h2>
        {waitingFees.length === 0 ? <AdminEmpty>No Direct Connect fees are waiting.</AdminEmpty> : (
          <div className="admin-live">
            {waitingFees.map((fee) => (
              <article key={fee.id}>
                <p>{fee.seeker.name} · {fee.job?.title ?? fee.project?.title ?? "Direct Connect"} · {formatProjectMoney(fee.feeMinor, fee.currency)}{escrowRailLabel(fee.payment?.method) ? ` · ${escrowRailLabel(fee.payment?.method)}` : ""}</p>
                <form action="/api/admin/control" method="post" className="grid gap-2">
                  <input type="hidden" name="action" value="connect-confirm" />
                  <input type="hidden" name="connectionId" value={fee.id} />
                  <input type="hidden" name="returnTo" value="/admin/payments" />
                  <label className="ops-check"><input type="checkbox" name="confirm" value="yes" required /> The money has been paid.</label>
                  <button className="button-primary min-h-11 w-fit rounded-full px-4 text-sm" type="submit">Confirm payment</button>
                </form>
              </article>
            ))}
          </div>
        )}
      </section>
      <section className="admin-panel">
        <h2>Escrow transfers waiting</h2>
        <p className="admin-note">Project pay a business sent by Skrill, PayPal, M-Pesa, or a bank account. Confirming it holds the money until the work is delivered.</p>
        {incomingEscrow.length === 0 ? <AdminEmpty>No escrow transfers are waiting.</AdminEmpty> : (
          <div className="admin-live">
            {incomingEscrow.map((row) => {
              const send = parseJson<{ send?: EscrowDestination }>(row.metadataJson, {}).send;
              const via = send && isEscrowRail(send.rail) ? destinationLabel(send) : escrowRailLabel(row.provider);
              return (
                <article key={row.id}>
                  <p>{row.employer.name} · {row.project.title} · {formatProjectMoney(row.amountMinor, row.currency)} · {via}</p>
                  <form action="/api/admin/control" method="post" className="grid gap-2">
                    <input type="hidden" name="action" value="escrow-receive" />
                    <input type="hidden" name="escrowId" value={row.id} />
                    <input type="hidden" name="returnTo" value="/admin/payments" />
                    <label className="ops-check"><input type="checkbox" name="confirm" value="yes" required /> The money has been paid into escrow.</label>
                    <button className="button-primary min-h-11 w-fit rounded-full px-4 text-sm" type="submit">Confirm transfer</button>
                  </form>
                </article>
              );
            })}
          </div>
        )}
      </section>
      <section className="admin-panel">
        <h2>Revenue by currency</h2>
        <p className="admin-note">Succeeded payments and released escrow, grouped by currency. Amounts are not converted and there is no combined total.</p>
        {revenue.length === 0 ? <AdminEmpty>No released or succeeded payments yet.</AdminEmpty> : (
          <ul className="admin-revenue">{revenue.map((row) => <li key={row.currency}>{formatProjectMoney(row.amountMinor, row.currency)}</li>)}</ul>
        )}
        <p className="admin-note">{currencies.length ? `Payout allow-list: ${currencies.join(", ")}. No rates are stored.` : "No payout currencies are enabled. No rates are stored."}</p>
      </section>
      {confirm && recordId && !confirmPayment && !confirmEscrow ? <p role="alert" className="admin-flash is-issue">That payment record was not found. Nothing was changed.</p> : null}
      {confirm === "refund" && (confirmPayment || confirmEscrow) ? (
        <ConfirmPost
          fields={{ action: "refund", kind: confirmPayment ? "payment" : "escrow", recordId: (confirmPayment ?? confirmEscrow)!.id, returnTo }}
          consequence={confirmEscrow ? `This records the escrow as refunded. ${(() => { const receive = readEscrowMoney(confirmEscrow.employer.attributes).receive; return receive ? `Return it to ${destinationLabel(receive)}.` : "The business has not chosen Skrill, PayPal, M-Pesa, or a bank account for the return."; })()} Raccoon will not contact a payment provider, and the talent is not marked paid.` : "This records the payment as refunded. Raccoon will not contact a payment provider, and the talent is not marked paid. No outcome card is created."}
          submitLabel="Record refund"
          cancelHref={returnTo}
        />
      ) : null}
      {confirm === "release" && confirmEscrow ? (
        bothMarks && confirmEscrow.status !== "released" && confirmEscrow.status !== "refunded" ? (
          <ConfirmPost
            fields={{ action: "escrow-release", escrowId: confirmEscrow.id, returnTo }}
            consequence={`This releases escrow for ${confirmEscrow.project.title} because both sides marked the project complete. ${(() => {
              const receive = readEscrowMoney(confirmEscrow.project.acceptedSeeker?.attributes).receive;
              return receive ? `Send the payout to ${destinationLabel(receive)}.` : "The talent has not chosen Skrill, PayPal, M-Pesa, or a bank account yet.";
            })()} The record will say Released by an administrator. An outcome card is created.`}
            submitLabel="Release escrow"
            cancelHref={returnTo}
          />
        ) : <p className="admin-flash is-issue" role="alert">Escrow can be released only when both sides have marked the project complete, and only if it is not already released or refunded.</p>
      ) : null}
      {confirm === "resolve" && (confirmPayment || confirmEscrow) ? (
        <ConfirmPost
          fields={{ action: "mark-resolved", kind: confirmPayment ? "payment" : "escrow", recordId: (confirmPayment ?? confirmEscrow)!.id, returnTo }}
          consequence="This closes the operational issue and writes the audit log. The amount and payment status stay the same."
          submitLabel="Mark resolved"
          cancelHref={returnTo}
        />
      ) : null}
      <form className="admin-filters" method="get">
        <label>Type
          <select name="type" defaultValue={type}>
            <option value="">Payments and escrow</option>
            <option value="payment">Payments</option>
            <option value="escrow">Escrow</option>
          </select>
        </label>
        <label>User<input name="q" defaultValue={q} placeholder="Name, email, or id" /></label>
        <label>Status
          <select name="status" defaultValue={status}>
            <option value="">Any</option>
            {["pending", "completed", "refunded", "failed", "awaiting", "held", "released"].map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
        </label>
        <label>From<input type="date" name="from" defaultValue={from} /></label>
        <label>To<input type="date" name="to" defaultValue={to} /></label>
        <label>Min<input name="min" defaultValue={oneParam(query.min)} inputMode="decimal" /></label>
        <label>Max<input name="max" defaultValue={oneParam(query.max)} inputMode="decimal" /></label>
        <button type="submit" className={confirm ? "admin-quiet-button" : undefined}>Apply</button>
        <Link href="/admin/payments">Clear</Link>
      </form>
      {showPayments ? (
        <section className="admin-panel">
          <h2>Payments</h2>
          {payments.length === 0 ? <AdminEmpty>No payments match these filters.</AdminEmpty> : (
            <AdminTable>
              <thead>
                <tr>
                  <th>User</th>
                  <th><SortLink href={adminHref("/admin/payments", current, { sort: "status", dir: sortToggle(paymentSort, paymentDir, "status"), page: null })} label="Status" active={paymentSort === "status"} dir={paymentDir} /></th>
                  <th><SortLink href={adminHref("/admin/payments", current, { sort: "amountMinor", dir: sortToggle(paymentSort, paymentDir, "amountMinor"), page: null })} label="Amount" active={paymentSort === "amountMinor"} dir={paymentDir} /></th>
                  <th><SortLink href={adminHref("/admin/payments", current, { sort: "createdAt", dir: sortToggle(paymentSort, paymentDir, "createdAt"), page: null })} label="Date" active={paymentSort === "createdAt"} dir={paymentDir} /></th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {payments.map((row) => {
                  const label = adminMoneyLabel("payment", row.status);
                  const outside = allowList.size > 0 && !allowList.has(row.currency.toUpperCase());
                  return (
                    <tr key={row.id}>
                      <td><Link href={`/admin/users/${row.user.id}`}>{row.user.name}</Link><br />{row.user.email}</td>
                      <td><StatusPill tone={label.tone}>{label.label}</StatusPill>{row.opsResolvedAt ? " · issue closed" : ""}{outside ? " · not in the payout allow-list" : ""}</td>
                      <td>{formatProjectMoney(row.amountMinor, row.currency)}</td>
                      <td>{shortDate(row.createdAt)}</td>
                      <td className="admin-row-actions">
                        {row.status !== "refunded" ? <Link href={adminHref("/admin/payments", current, { confirm: "refund", kind: "payment", id: row.id })}>Refund</Link> : null}
                        {row.status === "failed" && !row.opsResolvedAt ? <Link href={adminHref("/admin/payments", current, { confirm: "resolve", kind: "payment", id: row.id })}>Mark resolved</Link> : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </AdminTable>
          )}
          <AdminPager
            label="Payment pages"
            page={paymentWindow.page}
            pages={paymentWindow.pages}
            start={paymentWindow.start}
            end={paymentWindow.end}
            total={paymentTotal}
            previousHref={paymentWindow.page > 1 ? adminHref("/admin/payments", current, { page: String(paymentWindow.page - 1) }) : null}
            nextHref={paymentWindow.page < paymentWindow.pages ? adminHref("/admin/payments", current, { page: String(paymentWindow.page + 1) }) : null}
          />
        </section>
      ) : null}
      {showEscrow ? (
        <section className="admin-panel">
          <h2>Escrow</h2>
          {escrows.length === 0 ? <AdminEmpty>No escrow rows match these filters.</AdminEmpty> : (
            <AdminTable>
              <thead>
                <tr>
                  <th>Project</th>
                  <th><SortLink href={adminHref("/admin/payments", current, { esort: "status", edir: sortToggle(escrowSort, escrowDir, "status"), epage: null })} label="Status" active={escrowSort === "status"} dir={escrowDir} /></th>
                  <th><SortLink href={adminHref("/admin/payments", current, { esort: "amountMinor", edir: sortToggle(escrowSort, escrowDir, "amountMinor"), epage: null })} label="Amount" active={escrowSort === "amountMinor"} dir={escrowDir} /></th>
                  <th><SortLink href={adminHref("/admin/payments", current, { esort: "createdAt", edir: sortToggle(escrowSort, escrowDir, "createdAt"), epage: null })} label="Date" active={escrowSort === "createdAt"} dir={escrowDir} /></th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {escrows.map((row) => {
                  const label = adminMoneyLabel("escrow", row.status, row.releaseSource);
                  const outside = allowList.size > 0 && !allowList.has(row.currency.toUpperCase());
                  const ready = row.project.employerCompletedAt && row.project.seekerCompletedAt;
                  return (
                    <tr key={row.id}>
                      <td><Link href={`/admin/work/projects/${row.project.id}`}>{row.project.title}</Link><br />{row.employer.name}</td>
                      <td><StatusPill tone={label.tone}>{label.label}</StatusPill>{row.opsResolvedAt ? " · issue closed" : ""}{outside ? " · not in the payout allow-list" : ""}</td>
                      <td>{formatProjectMoney(row.amountMinor, row.currency)}</td>
                      <td>{shortDate(row.createdAt)}</td>
                      <td className="admin-row-actions">
                        {row.status !== "released" && row.status !== "refunded" && ready ? <Link href={adminHref("/admin/payments", current, { confirm: "release", kind: "escrow", id: row.id })}>Release</Link> : null}
                        {row.status !== "refunded" ? <Link href={adminHref("/admin/payments", current, { confirm: "refund", kind: "escrow", id: row.id })}>Refund</Link> : null}
                        {row.status === "failed" && !row.opsResolvedAt ? <Link href={adminHref("/admin/payments", current, { confirm: "resolve", kind: "escrow", id: row.id })}>Mark resolved</Link> : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </AdminTable>
          )}
          <AdminPager
            label="Escrow pages"
            page={escrowWindow.page}
            pages={escrowWindow.pages}
            start={escrowWindow.start}
            end={escrowWindow.end}
            total={escrowTotal}
            previousHref={escrowWindow.page > 1 ? adminHref("/admin/payments", current, { epage: String(escrowWindow.page - 1) }) : null}
            nextHref={escrowWindow.page < escrowWindow.pages ? adminHref("/admin/payments", current, { epage: String(escrowWindow.page + 1) }) : null}
          />
        </section>
      ) : null}
    </div>
  );
}

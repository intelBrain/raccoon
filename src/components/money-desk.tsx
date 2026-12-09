import { AdminPager } from "@/components/admin-ui";
import { prisma } from "@/lib/db";
import { oneParam, pageWindow, parsePage } from "@/lib/admin-control";
import { fundsAreFrozen } from "@/lib/funds-freeze";
import { formatProjectMoney } from "@/lib/project-loop";

function ledgerHref(pagePath: string, query: Record<string, string | string[] | undefined>, page: number) {
  const params = new URLSearchParams();
  for (const [key, raw] of Object.entries(query)) {
    if (key === "ledger") continue;
    const value = Array.isArray(raw) ? raw[0] : raw;
    if (value) params.set(key, value);
  }
  if (page > 1) params.set("ledger", String(page));
  const text = params.toString();
  return `${text ? `${pagePath}?${text}` : pagePath}#money-desk`;
}

export async function MoneyDesk({
  action,
  pagePath,
  returnTo,
  query,
}: {
  action: string;
  pagePath: string;
  returnTo?: string;
  query: Record<string, string | string[] | undefined>;
}) {
  const lookup = oneParam(query.user).trim().slice(0, 120);
  const paymentCount = await prisma.payment.count();
  const ledger = pageWindow(parsePage(query.ledger), paymentCount);
  const [payments, ready, incoming, target] = await Promise.all([
    prisma.payment.findMany({
      orderBy: { createdAt: "desc" },
      skip: ledger.skip,
      take: 25,
      select: {
        id: true,
        status: true,
        amountMinor: true,
        currency: true,
        provider: true,
        method: true,
        createdAt: true,
        user: { select: { name: true, email: true } },
      },
    }),
    prisma.projectEscrow.findMany({
      where: {
        status: { in: ["held", "awaiting_payment", "failed"] },
        project: {
          status: { in: ["accepted", "in_progress"] },
          employerCompletedAt: { not: null },
          seekerCompletedAt: { not: null },
          acceptedSeekerId: { not: null },
        },
      },
      orderBy: { updatedAt: "desc" },
      take: 8,
      select: { id: true, status: true, amountMinor: true, currency: true, project: { select: { title: true } } },
    }),
    prisma.projectEscrow.findMany({
      where: { status: "awaiting_payment", provider: { in: ["skrill", "paypal", "mpesa", "bank"] } },
      orderBy: { updatedAt: "desc" },
      take: 8,
      select: { id: true, amountMinor: true, currency: true, provider: true, project: { select: { title: true } } },
    }),
    lookup
      ? prisma.user.findFirst({
          where: {
            deletedAt: null,
            role: { in: ["seeker", "employer"] },
            OR: [{ id: lookup }, { email: lookup.toLowerCase() }],
          },
          select: { id: true, name: true, email: true, role: true, status: true, attributes: true },
        })
      : Promise.resolve(null),
  ]);

  return (
    <section id="money-desk" className="ops-section admin-panel">
      <div className="ops-section-head">
        <h2>Payments</h2>
        <form action={pagePath} method="get" className="ops-filters">
          <label>
            Account
            <input name="user" defaultValue={lookup} placeholder="Email or user id" maxLength={120} />
          </label>
          <button type="submit">Open</button>
        </form>
      </div>
      <p className="admin-note">Every payment, newest first. The day, week, and month filter does not apply to this ledger.</p>
      {payments.length === 0 ? <p className="admin-empty">No payments yet.</p> : (
        <ul className="ops-list">
          {payments.map((payment) => (
            <li key={payment.id}>
              <span>{payment.user.name} · {payment.user.email}</span>
              <span>{formatProjectMoney(payment.amountMinor, payment.currency)} · {payment.provider} · {payment.status}</span>
            </li>
          ))}
        </ul>
      )}
      <AdminPager
        label="All payments"
        {...ledger}
        total={paymentCount}
        previousHref={ledger.page > 1 ? ledgerHref(pagePath, query, ledger.page - 1) : null}
        nextHref={ledger.page < ledger.pages ? ledgerHref(pagePath, query, ledger.page + 1) : null}
      />

      <h3 className="ops-subhead">Freeze</h3>
      {target ? <p>{target.name} · {target.email} · {target.role} · {target.status}{fundsAreFrozen(target.attributes) ? " · funds frozen" : " · funds open"}</p> : <p className="admin-note">{lookup ? "No talent or business account matches that email or id." : "Use the talent or business email, or the user id."}</p>}
      <div className="ops-stack">
        <FreezeForm action={action} returnTo={returnTo} userId={target?.id ?? ""} name="freeze-account" label="Freeze account" note="They are signed out and cannot sign in." />
        <FreezeForm action={action} returnTo={returnTo} userId={target?.id ?? ""} name="restore-account" label="Restore account" note="They can sign in again. Frozen funds stay frozen." />
        <FreezeForm action={action} returnTo={returnTo} userId={target?.id ?? ""} name="freeze-funds" label="Freeze funds" note="They cannot send money, and escrow on their account cannot be completed." />
        <FreezeForm action={action} returnTo={returnTo} userId={target?.id ?? ""} name="thaw-funds" label="Unfreeze funds" note="They can send money again." />
      </div>

      <h3 className="ops-subhead">Complete escrow</h3>
      <p className="admin-note">Both sides have marked the work complete. Unfreeze the business and the talent first if their funds are frozen.</p>
      {ready.length === 0 ? <p className="admin-empty">No escrow is ready to complete.</p> : (
        <ul className="ops-list">
          {ready.map((row) => (
            <li key={row.id}>
              <span>{row.project.title} · {formatProjectMoney(row.amountMinor, row.currency)} · {row.status.replaceAll("_", " ")}</span>
              <form action={action} method="post" className="ops-stack">
                {returnTo ? <input type="hidden" name="returnTo" value={returnTo} /> : null}
                <input type="hidden" name="action" value="complete-escrow" />
                <input type="hidden" name="escrowId" value={row.id} />
                <label>Reason<textarea name="reason" required minLength={8} maxLength={500} rows={2} placeholder="Why this payment is complete" /></label>
                <label className="ops-check"><input type="checkbox" name="confirm" value="yes" required /> Release this payment to the talent.</label>
                <button type="submit">Complete payment</button>
              </form>
            </li>
          ))}
        </ul>
      )}

      <h3 className="ops-subhead">Transfers waiting</h3>
      {incoming.length === 0 ? <p className="admin-empty">No Skrill, PayPal, M-Pesa, or bank transfer is waiting.</p> : (
        <ul className="ops-list">
          {incoming.map((row) => (
            <li key={row.id}>
              <span>{row.project.title} · {formatProjectMoney(row.amountMinor, row.currency)} · {row.provider}</span>
              <form action={action} method="post" className="ops-stack">
                {returnTo ? <input type="hidden" name="returnTo" value={returnTo} /> : null}
                <input type="hidden" name="action" value="confirm-escrow" />
                <input type="hidden" name="escrowId" value={row.id} />
                <label>Reason<textarea name="reason" required minLength={8} maxLength={500} rows={2} placeholder="How you confirmed the transfer arrived" /></label>
                <label className="ops-check"><input type="checkbox" name="confirm" value="yes" required /> The transfer has arrived and can be held.</label>
                <button type="submit">Hold transfer</button>
              </form>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function FreezeForm({
  action,
  returnTo,
  userId,
  name,
  label,
  note,
}: {
  action: string;
  returnTo?: string;
  userId: string;
  name: string;
  label: string;
  note: string;
}) {
  return (
    <form action={action} method="post" className="ops-stack">
      {returnTo ? <input type="hidden" name="returnTo" value={returnTo} /> : null}
      <input type="hidden" name="action" value={name} />
      <label>
        Account
        <input name="userId" required defaultValue={userId} placeholder="Email or user id" maxLength={120} />
      </label>
      <p className="admin-note">{note}</p>
      <label>
        Reason
        <textarea name="reason" required minLength={8} maxLength={500} rows={2} placeholder="What they did" />
      </label>
      <label className="ops-check"><input type="checkbox" name="confirm" value="yes" required /> {label}.</label>
      <button type="submit">{label}</button>
    </form>
  );
}

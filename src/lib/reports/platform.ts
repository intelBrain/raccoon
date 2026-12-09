import type { Prisma } from "@prisma/client";
import { ensureAccountCodes } from "../account-id.ts";
import { prisma } from "../db.ts";
import { platformAnalytics } from "../platform-analytics.ts";
import { COMPANY_LETTERHEAD, reportTitle } from "./letterhead.ts";
import type { Report } from "./render";

type Sheet = Report["sheets"][number];

async function ledgerSheets(db: Prisma.TransactionClient, end: Date): Promise<Sheet[]> {
  const payments = await db.payment.findMany({
    where: { createdAt: { lte: end } },
    select: {
      id: true, providerRef: true, provider: true, method: true, status: true, reviewStatus: true,
      amountMinor: true, currency: true, connectionId: true, userId: true, createdAt: true, updatedAt: true,
      user: { select: { name: true, email: true, accountCode: true } },
    },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });
  const totals = new Map<string, Map<string, { transactions: number; amountMinor: number }>>();
  for (const payment of payments) {
    const statuses = totals.get(payment.currency) ?? new Map<string, { transactions: number; amountMinor: number }>();
    const total = statuses.get(payment.status) ?? { transactions: 0, amountMinor: 0 };
    total.transactions++;
    total.amountMinor += payment.amountMinor;
    statuses.set(payment.status, total);
    totals.set(payment.currency, statuses);
  }
  return [
    { name: "Payment totals", columns: ["Currency", "Payment status", "Transactions", "Amount (minor units)"],
      rows: [...totals.keys()].sort().flatMap(currency => {
        const statuses = totals.get(currency)!;
        return [...statuses.keys()].sort().map(status => {
          const total = statuses.get(status)!;
          return [currency, status, total.transactions, total.amountMinor];
        });
      }) },
    { name: "Payment ledger", columns: ["Payment ID", "Provider reference", "Provider", "Method", "Payment status",
      "Review status", "Amount (minor units)", "Currency", "Account ID", "User name", "User email", "Connection ID", "Created at (UTC)", "Updated at (UTC)"],
      rows: payments.map(p => [p.id, p.providerRef, p.provider, p.method, p.status, p.reviewStatus,
        p.amountMinor, p.currency, p.user.accountCode, p.user.name, p.user.email, p.connectionId, p.createdAt, p.updatedAt]) },
  ];
}

export async function platformReport(scope: "operations" | "payments", generatedAt: Date): Promise<Report> {
  await ensureAccountCodes(prisma);
  // Use one database snapshot so summaries and detail rows reconcile during concurrent writes.
  return prisma.$transaction(async (db): Promise<Report> => {
    const ledger = await ledgerSheets(db, generatedAt);
    if (scope === "payments") {
      return { title: reportTitle(scope), generatedAt, letterhead: COMPANY_LETTERHEAD, sheets: ledger };
    }

    const [a, flags, audits] = await Promise.all([
      platformAnalytics(db, generatedAt),
      db.featureFlag.findMany({ orderBy: { key: "asc" } }),
      db.auditLog.findMany({ where: { createdAt: { lte: generatedAt } }, orderBy: [{ createdAt: "desc" }, { id: "asc" }] }),
    ]);
    return { title: reportTitle(scope), generatedAt, letterhead: COMPANY_LETTERHEAD, sheets: [
      { name: "Operations overview", columns: ["Metric", "Value"], rows: [
        ["Generated at / inclusive period end (UTC)", generatedAt],
        ["Today starts (UTC)", a.periods.today],
        ["14 calendar days start (UTC)", a.periods.trendStart],
        ["Rolling 30 days start (UTC)", a.periods.activeSince],
        ["Total users (non-deleted)", a.userCount],
        ["Users logged in today", a.activeToday],
        ["Users logged in during last 30 days", a.activeMonth],
        ["Total jobs (non-deleted)", a.jobCount], ["Open jobs", a.openJobCount], ["Total job views", a.totalJobViews],
        ["Applications (non-deleted jobs and seekers)", a.applicationCount],
        ["Payment transactions", a.paymentCount], ["Successful payments", a.succeededPayments],
        ["Tracked event types", a.eventBreakdown.length], ["Tracked events, all time", a.eventBreakdown.reduce((sum, e) => sum + e.count, 0)],
      ] },
      { name: "Marketplace growth", columns: ["UTC calendar date", "Signups", "Jobs posted", "Applications", "Activity events"],
        rows: a.trend.map(d => [new Date(`${d.date}T00:00:00.000Z`), d.signups, d.jobs, d.applications, d.activity]) },
      { name: "Application pipeline", columns: ["Pipeline stage", "Applications"], rows: a.applicationBreakdown.map(r => [r.stage, r.count]) },
      { name: "Connections", columns: ["Connection status", "Connections"], rows: a.connectionBreakdown.map(r => [r.status, r.count]) },
      { name: "Activity, 14 days", columns: ["Event", "Count"], rows: a.recentEventBreakdown.map(r => [r.name, r.count]) },
      { name: "All tracked events", columns: ["Event", "Count"], rows: a.eventBreakdown.map(r => [r.name, r.count]) },
      { name: "Revenue by currency", columns: ["Currency", "Succeeded amount (minor units)", "Successful transactions"],
        rows: a.revenue.map(r => [r.currency, r.amountMinor, r.transactions]) },
      { name: "User accounts", columns: ["Account ID", "Name", "Email", "Role", "Department", "Status", "KYC status", "Wallet balance (minor units)", "Wallet currency", "Created at (UTC)", "Last login (UTC)"],
        rows: a.users.map(u => [u.accountCode, u.name, u.email, u.role, u.department, u.status, u.kycStatus, u.wallet?.balance ?? null, u.wallet?.currency ?? null, u.createdAt, u.lastLoginAt]) },
      { name: "Feature flags", columns: ["Flag ID", "Key", "Enabled", "Payload"], rows: flags.map(f => [f.id, f.key, f.enabled, f.payload]) },
      ...ledger,
      { name: "Audit activity", columns: ["Audit ID", "Action", "Entity", "Entity ID", "Actor user ID", "IP address", "Metadata", "Created at (UTC)"],
        rows: audits.map(r => [r.id, r.action, r.entity, r.entityId, r.userId, r.ip, r.metadata, r.createdAt]) },
    ] };
  }, { isolationLevel: "Serializable", timeout: 120_000 });
}

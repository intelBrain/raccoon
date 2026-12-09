import type { Prisma } from "@prisma/client";

const DAY = 86_400_000;

export function platformPeriods(end: Date) {
  const today = new Date(end);
  today.setUTCHours(0, 0, 0, 0);
  return {
    today,
    trendStart: new Date(today.getTime() - 13 * DAY),
    activeSince: new Date(end.getTime() - 30 * DAY),
    end,
  };
}

export const accountSelect = {
  id: true, accountCode: true, name: true, email: true, department: true, role: true, status: true,
  kycStatus: true, createdAt: true, lastLoginAt: true,
  wallet: { select: { balance: true, currency: true } },
} as const;

/** The dashboard and exports intentionally use the same populations and time windows. */
export async function platformAnalytics(db: Prisma.TransactionClient, end: Date) {
  const periods = platformPeriods(end);
  const createdAt = { lte: end };
  const recent = { gte: periods.trendStart, lte: end };
  const jobWhere = { deletedAt: null, createdAt };
  const applicationWhere = { job: { deletedAt: null }, seeker: { deletedAt: null }, createdAt };
  const [users, jobs, openJobCount, jobTrend, stages, applicationTrend, connectionGroups, paymentGroups, eventGroups, eventTrend] = await Promise.all([
    db.user.findMany({ where: { deletedAt: null, createdAt }, select: accountSelect, orderBy: [{ createdAt: "desc" }, { id: "asc" }] }),
    db.job.aggregate({ where: jobWhere, _count: true, _sum: { views: true } }),
    db.job.count({ where: { ...jobWhere, status: "open" } }),
    db.job.findMany({ where: { ...jobWhere, createdAt: recent }, select: { createdAt: true } }),
    db.application.groupBy({ by: ["stage"], where: applicationWhere, _count: true }),
    db.application.findMany({ where: { ...applicationWhere, createdAt: recent }, select: { createdAt: true } }),
    db.connection.groupBy({ by: ["status"], where: { createdAt }, _count: true }),
    db.payment.groupBy({ by: ["currency", "status"], where: { createdAt }, _sum: { amountMinor: true }, _count: true, orderBy: [{ currency: "asc" }, { status: "asc" }] }),
    db.analyticsEvent.groupBy({ by: ["name"], where: { createdAt }, _count: true }),
    db.analyticsEvent.findMany({ where: { createdAt: recent }, select: { name: true, createdAt: true } }),
  ]);
  const trend = Array.from({ length: 14 }, (_, day) => {
    const date = new Date(periods.trendStart.getTime() + day * DAY);
    return {
      date: date.toISOString().slice(0, 10),
      label: date.toLocaleDateString("en", { month: "short", day: "numeric", timeZone: "UTC" }),
      signups: 0, jobs: 0, applications: 0, activity: 0,
    };
  });
  function countDay(date: Date, field: "signups" | "jobs" | "applications" | "activity") {
    const index = Math.floor((date.getTime() - periods.trendStart.getTime()) / DAY);
    if (trend[index]) trend[index][field]++;
  }
  let activeToday = 0;
  let activeMonth = 0;
  for (const user of users) {
    countDay(user.createdAt, "signups");
    if (!user.lastLoginAt || user.lastLoginAt > end) continue;
    if (user.lastLoginAt >= periods.today) activeToday++;
    if (user.lastLoginAt >= periods.activeSince) activeMonth++;
  }
  for (const row of jobTrend) countDay(row.createdAt, "jobs");
  for (const row of applicationTrend) countDay(row.createdAt, "applications");
  const recentCounts = new Map<string, number>();
  for (const row of eventTrend) {
    countDay(row.createdAt, "activity");
    recentCounts.set(row.name, (recentCounts.get(row.name) ?? 0) + 1);
  }
  const byCount = (a: { count: number }, b: { count: number }) => b.count - a.count;
  const stageOrder = ["applied", "shortlisted", "interviewed", "hired", "rejected"];
  const rank = (stage: string) => stageOrder.includes(stage) ? stageOrder.indexOf(stage) : stageOrder.length;
  const applicationBreakdown = stages.map(row => ({ stage: row.stage, count: row._count }))
    .sort((a, b) => rank(a.stage) - rank(b.stage) || a.stage.localeCompare(b.stage));
  const statusCounts = new Map<string, number>();
  for (const row of paymentGroups) statusCounts.set(row.status, (statusCounts.get(row.status) ?? 0) + row._count);
  const revenue = paymentGroups.filter(row => row.status === "succeeded")
    .map(row => ({ currency: row.currency, amountMinor: row._sum.amountMinor ?? 0, transactions: row._count }));
  return {
    periods, users, userCount: users.length, activeToday, activeMonth, trend, openJobCount,
    jobCount: jobs._count, totalJobViews: jobs._sum.views ?? 0,
    applicationCount: applicationBreakdown.reduce((sum, stage) => sum + stage.count, 0),
    applicationBreakdown, connectionBreakdown: connectionGroups.map(row => ({ status: row.status, count: row._count })).sort(byCount),
    eventBreakdown: eventGroups.map(row => ({ name: row.name, count: row._count })).sort(byCount),
    recentEventBreakdown: Array.from(recentCounts, ([name, count]) => ({ name, count })).sort(byCount),
    revenue, paymentGroups, paymentStatusRows: Array.from(statusCounts, ([status, count]) => ({ status, count })),
    paymentCount: paymentGroups.reduce((sum, row) => sum + row._count, 0),
    succeededPayments: statusCounts.get("succeeded") ?? 0,
  };
}

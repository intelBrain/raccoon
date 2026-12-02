import { NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth";
import { prisma } from "@/lib/db";

export async function GET() {
  await requirePermission("admin:panel");
  const [users, jobs, applications, connections, payments, events] = await Promise.all([
    prisma.user.groupBy({ by: ["role"], _count: true }),
    prisma.job.count({ where: { deletedAt: null } }),
    prisma.application.groupBy({ by: ["stage"], _count: true }),
    prisma.connection.groupBy({ by: ["status"], _count: true }),
    prisma.payment.groupBy({ by: ["provider", "status"], _count: true, _sum: { amountMinor: true } }),
    prisma.analyticsEvent.groupBy({ by: ["name"], _count: true }),
  ]);
  const succeeded = await prisma.payment.aggregate({
    where: { status: "succeeded" },
    _sum: { amountMinor: true },
    _count: true,
  });
  return NextResponse.json({
    users,
    jobs,
    applications,
    connections,
    payments,
    events,
    revenueMinor: succeeded._sum.amountMinor ?? 0,
    paidCount: succeeded._count,
  });
}

import { NextRequest, NextResponse } from "next/server";
import { requireDepartmentPermission } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { isDepartmentId } from "@/lib/department-types";
import { csvLine, opsRange } from "@/lib/ops-board";

export async function GET(request: NextRequest, { params }: { params: Promise<{ department: string }> }) {
  const { department } = await params;
  if (!isDepartmentId(department) || (department !== "finance" && department !== "accounting")) {
    return NextResponse.json({ error: "Not found." }, { status: 404 });
  }
  try {
    await requireDepartmentPermission(department === "finance" ? "finance:read" : "finance:accounts", department);
  } catch {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }
  const url = new URL(request.url);
  const { start, end, range } = opsRange(url.searchParams.get("range") ?? undefined);
  const userId = (url.searchParams.get("user") ?? "").trim();
  const rows = await prisma.payment.findMany({
    where: {
      createdAt: { gte: start, lte: end },
      ...(department === "accounting" && userId ? { userId } : {}),
    },
    select: {
      id: true, createdAt: true, status: true, currency: true, amountMinor: true, provider: true, providerRef: true, reviewStatus: true,
      user: { select: { name: true, email: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 5000,
  });
  const lines = [
    csvLine(["id", "created", "user", "email", "status", "review", "currency", "amountMinor", "provider", "providerRef"]),
    ...rows.map((row) => csvLine([
      row.id,
      row.createdAt.toISOString(),
      row.user.name,
      row.user.email,
      row.status,
      row.reviewStatus,
      row.currency,
      row.amountMinor,
      row.provider,
      row.providerRef ?? "",
    ])),
  ];
  return new NextResponse(lines.join("\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="raccoon-${department}-${range}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}

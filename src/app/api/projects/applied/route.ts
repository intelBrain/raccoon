import { NextResponse } from "next/server";
import { currentAccount } from "@/lib/auth";
import { prisma } from "@/lib/db";

export async function GET() {
  const user = await currentAccount();
  if (!user || user.role !== "seeker") return NextResponse.json({ ids: [] });
  const rows = await prisma.projectApplication.findMany({
    where: { seekerId: user.id },
    select: { projectId: true },
  });
  return NextResponse.json({ ids: rows.map((row) => row.projectId) });
}

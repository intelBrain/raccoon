import { NextRequest, NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { issueRaccoonMailbox } from "@/lib/mailbox";
import { prisma } from "@/lib/db";
import { hasSameOrigin } from "@/lib/request-origin";

export async function POST(request: NextRequest) {
  if (!hasSameOrigin(request)) return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403 });
  const user = await currentUser();
  if (!user || user.role !== "employer") return NextResponse.json({ error: "Sign in as an employer." }, { status: 401 });
  const profile = await prisma.employerProfile.findUnique({ where: { userId: user.id }, select: { companyName: true } });
  const mailbox = await issueRaccoonMailbox(user.id, profile?.companyName || user.name);
  const inbound = (process.env.INBOUND_EMAIL_SECRET || "").length >= 32;
  return NextResponse.json({ address: mailbox.address, inbound }, { headers: { "Cache-Control": "no-store" } });
}

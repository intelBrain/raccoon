import { NextRequest, NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { mpesaPhase } from "@/lib/connections";
import { prisma } from "@/lib/db";

export async function GET(request: NextRequest) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });
  const connectionId = request.nextUrl.searchParams.get("connection") ?? "";
  if (!connectionId) return NextResponse.json({ error: "Missing payment." }, { status: 400 });
  const payment = await prisma.payment.findFirst({
    where: { connectionId, provider: "mpesa", method: "mpesa", userId: user.id },
    select: { status: true, metadataJson: true },
  });
  if (!payment) return NextResponse.json({ error: "Payment not found." }, { status: 404 });
  return NextResponse.json(
    { phase: mpesaPhase(payment.status, payment.metadataJson) },
    { headers: { "Cache-Control": "no-store" } },
  );
}

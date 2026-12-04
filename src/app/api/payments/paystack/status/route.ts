import { NextRequest, NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { fulfillPaystackPayment, paystackPhase } from "@/lib/connections";
import { prisma } from "@/lib/db";
import { verifyPaystackTransaction } from "@/lib/payments/paystack";

export async function GET(request: NextRequest) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });
  const connectionId = request.nextUrl.searchParams.get("connection") ?? "";
  if (!connectionId) return NextResponse.json({ error: "Missing payment." }, { status: 400 });
  const payment = await prisma.payment.findFirst({
    where: { connectionId, provider: "paystack", userId: user.id },
    select: { status: true, providerRef: true, amountMinor: true, currency: true },
  });
  if (!payment) return NextResponse.json({ error: "Payment not found." }, { status: 404 });
  if (payment.status === "pending" && payment.providerRef) {
    const secret = process.env.PAYSTACK_SECRET_KEY ?? "";
    const verified = await verifyPaystackTransaction(secret, payment.providerRef).catch(() => null);
    if (verified && verified.amountMinor === payment.amountMinor && verified.currency === payment.currency.toUpperCase()) {
      try {
        await fulfillPaystackPayment(verified);
        return NextResponse.json({ phase: "verified" }, { headers: { "Cache-Control": "no-store" } });
      } catch (error) {
        console.error("Paystack verification could not be applied:", error instanceof Error ? error.message : "unknown");
      }
    }
  }
  return NextResponse.json({ phase: paystackPhase(payment.status) }, { headers: { "Cache-Control": "no-store" } });
}

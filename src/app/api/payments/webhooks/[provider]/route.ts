import { NextRequest, NextResponse } from "next/server";
import Stripe from "stripe";
import { fulfillStripeCheckoutPayment } from "@/lib/connections";
import { prisma } from "@/lib/db";
import { parseProviderRefundStatus, paymentStatusAfterRefund } from "@/lib/payments/refund-policy";
import { verifyStripeWebhookEvent } from "@/lib/payments/webhook-verification";

export async function POST(request: NextRequest, context: { params: Promise<{ provider: string }> }) {
  const { provider } = await context.params;
  if (provider !== "stripe") {
    return NextResponse.json({ error: "Unsupported payment provider." }, { status: 404 });
  }

  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!webhookSecret) {
    return NextResponse.json({ error: "Stripe webhook verification is not configured." }, { status: 503 });
  }
  const signature = request.headers.get("stripe-signature");
  if (!signature) {
    return NextResponse.json({ error: "Missing Stripe signature." }, { status: 400 });
  }

  const payload = await request.text();
  let event: Stripe.Event;
  try {
    event = verifyStripeWebhookEvent(payload, signature, webhookSecret);
  } catch (error) {
    console.warn(
      "Rejected Stripe webhook with invalid signature:",
      error instanceof Error ? error.message : "Unknown signature error",
    );
    return NextResponse.json({ error: "Invalid Stripe webhook signature." }, { status: 400 });
  }

  if (event.type === "refund.updated" || event.type === "charge.refund.updated") {
    const refund = event.data.object;
    const paymentId = refund.metadata?.paymentId;
    if (!paymentId) return NextResponse.json({ received: true });
    const payment = await prisma.payment.findFirst({
      where: { id: paymentId, provider: "stripe", status: "refund_pending" },
      select: { id: true, connectionId: true, amountMinor: true, currency: true },
    });
    if (
      !payment ||
      refund.amount !== payment.amountMinor ||
      refund.currency?.toLowerCase() !== payment.currency.toLowerCase()
    ) {
      return NextResponse.json({ received: true });
    }

    const providerStatus = parseProviderRefundStatus(refund.status);
    if (!providerStatus) return NextResponse.json({ received: true });
    const nextStatus = paymentStatusAfterRefund(providerStatus);
    if (nextStatus !== "refund_pending") {
      await prisma.$transaction(async (transaction) => {
        const updated = await transaction.payment.updateMany({
          where: { id: payment.id, status: "refund_pending" },
          data: { status: nextStatus },
        });
        if (updated.count !== 1) return;
        if (nextStatus === "refunded" && payment.connectionId) {
          await transaction.connection.updateMany({
            where: { id: payment.connectionId, status: { in: ["active", "hired"] } },
            data: { status: "refunded" },
          });
        }
        await transaction.auditLog.create({
          data: {
            action: nextStatus === "refunded" ? "payment.refund.stripe" : "payment.refund.failed",
            entity: "Payment",
            entityId: payment.id,
            metadata: JSON.stringify({ providerStatus: refund.status, eventId: event.id }),
          },
        });
      });
    }
    return NextResponse.json({ received: true });
  }

  if (event.type === "checkout.session.expired" || event.type === "checkout.session.async_payment_failed") {
    const session = event.data.object;
    const paymentStatus = event.type === "checkout.session.expired" ? "expired" : "failed";
    const connectionStatus = event.type === "checkout.session.expired" ? "payment_expired" : "payment_failed";
    const payment = await prisma.payment.findFirst({
      where: { provider: "stripe", providerRef: session.id, status: "pending" },
      select: { id: true, connectionId: true },
    });
    if (payment) {
      await prisma.$transaction(async (transaction) => {
        const updated = await transaction.payment.updateMany({
          where: { id: payment.id, status: "pending" },
          data: { status: paymentStatus },
        });
        if (updated.count !== 1) return;
        if (payment.connectionId) {
          await transaction.connection.updateMany({
            where: { id: payment.connectionId, status: "pending_payment" },
            data: { status: connectionStatus },
          });
        }
        await transaction.auditLog.create({
          data: {
            action: `payment.provider.${paymentStatus}`,
            entity: "Payment",
            entityId: payment.id,
            metadata: JSON.stringify({ provider: "stripe", providerRef: session.id, eventId: event.id }),
          },
        });
      });
    }
    return NextResponse.json({ received: true });
  }

  if (
    event.type !== "checkout.session.completed" &&
    event.type !== "checkout.session.async_payment_succeeded"
  ) {
    return NextResponse.json({ received: true });
  }

  const session = event.data.object;
  if (session.payment_status !== "paid") {
    return NextResponse.json({ received: true });
  }
  const connectionId = session.metadata?.connectionId;
  const userId = session.metadata?.userId;
  if (
    session.mode !== "payment" ||
    !connectionId ||
    !userId ||
    session.client_reference_id !== connectionId ||
    session.amount_total === null ||
    !session.currency
  ) {
    console.error("Stripe Checkout session is missing required Raccoon payment metadata.", session.id);
    return NextResponse.json({ error: "Stripe session could not be reconciled." }, { status: 400 });
  }

  try {
    await fulfillStripeCheckoutPayment({
      sessionId: session.id,
      connectionId,
      userId,
      amountMinor: session.amount_total,
      currency: session.currency,
    });
  } catch (error) {
    console.error(
      "Could not fulfill verified Stripe Checkout payment:",
      error instanceof Error ? error.message : "Unknown fulfillment error",
    );
    return NextResponse.json({ error: "Stripe payment fulfillment failed." }, { status: 500 });
  }

  return NextResponse.json({ received: true });
}

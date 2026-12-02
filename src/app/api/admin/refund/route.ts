import { NextRequest, NextResponse } from "next/server";
import Stripe from "stripe";
import { requirePermission } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { hasSameOrigin, redirectToPath } from "@/lib/request-origin";
import { parseProviderRefundStatus, paymentStatusAfterRefund } from "@/lib/payments/refund-policy";

function errorResponse(message: string, status: number) {
  return NextResponse.json({ error: message }, { status, headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: NextRequest) {
  if (!hasSameOrigin(request)) return errorResponse("Cross-origin request rejected.", 403);
  let admin: Awaited<ReturnType<typeof requirePermission>>;
  try {
    admin = await requirePermission("payments:refund");
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not authorize this request.";
    return errorResponse(message, message === "Unauthorized" ? 401 : 403);
  }

  const form = await request.formData();
  const paymentId = String(form.get("paymentId") || "");
  if (!paymentId) return errorResponse("A payment is required.", 400);
  const payment = await prisma.payment.findUnique({
    where: { id: paymentId },
    select: {
      id: true,
      userId: true,
      connectionId: true,
      provider: true,
      method: true,
      status: true,
      amountMinor: true,
      currency: true,
      providerRef: true,
    },
  });
  if (!payment) return errorResponse("Payment not found.", 404);
  if (payment.status !== "succeeded" && payment.status !== "refund_pending") {
    return errorResponse("Only successful payments can be refunded.", 409);
  }

  if (payment.provider === "wallet" && payment.method === "wallet") {
    const wallet = await prisma.wallet.findUnique({ where: { userId: payment.userId } });
    if (!wallet || wallet.currency.toLowerCase() !== payment.currency.toLowerCase()) {
      return errorResponse("The original wallet is unavailable or uses a different currency; no refund was issued.", 409);
    }
    try {
      await prisma.$transaction(async (transaction) => {
        const claimed = await transaction.payment.updateMany({
          where: { id: payment.id, provider: "wallet", status: "succeeded" },
          data: { status: "refunded" },
        });
        if (claimed.count !== 1) throw new Error("REFUND_ALREADY_PROCESSED");
        await transaction.wallet.update({
          where: { id: wallet.id },
          data: { balance: { increment: payment.amountMinor } },
        });
        await transaction.walletLedger.create({
          data: { walletId: wallet.id, amount: payment.amountMinor, kind: "refund", reference: payment.id },
        });
        if (payment.connectionId) {
          await transaction.connection.updateMany({
            where: { id: payment.connectionId, status: { in: ["active", "hired"] } },
            data: { status: "refunded" },
          });
        }
        await transaction.auditLog.create({
          data: {
            action: "payment.refund.wallet",
            entity: "Payment",
            entityId: payment.id,
            userId: admin.id,
            metadata: JSON.stringify({ amountMinor: payment.amountMinor, currency: payment.currency }),
          },
        });
      });
      return redirectToPath("/admin?refund=success");
    } catch (error) {
      if (error instanceof Error && error.message === "REFUND_ALREADY_PROCESSED") {
        return errorResponse("This payment has already been refunded or is being processed.", 409);
      }
      console.error("Could not refund wallet payment:", error);
      return errorResponse("The wallet refund could not be completed. No refund was recorded.", 503);
    }
  }

  if (payment.provider !== "stripe" || payment.method !== "card" || !payment.providerRef) {
    return errorResponse("This payment provider does not support automated refunds.", 400);
  }
  const secretKey = process.env.STRIPE_SECRET_KEY;
  if (!secretKey) return errorResponse("Stripe refunds are not configured.", 503);

  if (payment.status === "succeeded") {
  const claim = await prisma.payment.updateMany({
    where: { id: payment.id, status: "succeeded" },
    data: { status: "refund_pending" },
  });
  if (claim.count !== 1) return errorResponse("This payment has already been refunded or is being processed.", 409);
  }

  const stripe = new Stripe(secretKey);
  let refundRequestStarted = false;
  try {
    const session = await stripe.checkout.sessions.retrieve(payment.providerRef);
    const paymentIntentId = typeof session.payment_intent === "string"
      ? session.payment_intent
      : session.payment_intent?.id;
    if (
      session.mode !== "payment" ||
      session.payment_status !== "paid" ||
      session.amount_total !== payment.amountMinor ||
      session.currency?.toLowerCase() !== payment.currency.toLowerCase() ||
      session.client_reference_id !== payment.connectionId ||
      session.metadata?.connectionId !== payment.connectionId ||
      session.metadata?.userId !== payment.userId ||
      !paymentIntentId
    ) {
      throw new Error("The Stripe Checkout session does not match the successful payment record.");
    }
    refundRequestStarted = true;
    const refund = await stripe.refunds.create({
      payment_intent: paymentIntentId,
      metadata: { paymentId: payment.id },
    }, {
      idempotencyKey: `raccoon-refund-${payment.id}`,
    });

    const providerStatus = parseProviderRefundStatus(refund.status);
    if (!providerStatus) throw new Error("Stripe returned an unknown refund status.");
    const nextStatus = paymentStatusAfterRefund(providerStatus);
    if (nextStatus === "refunded") {
      await prisma.$transaction(async (transaction) => {
        const updated = await transaction.payment.updateMany({
          where: { id: payment.id, status: "refund_pending" },
          data: { status: "refunded" },
        });
        if (updated.count !== 1) {
          const current = await transaction.payment.findUnique({ where: { id: payment.id }, select: { status: true } });
          if (current?.status !== "refunded") throw new Error("The payment refund could not be reconciled.");
        }
        if (payment.connectionId) {
          await transaction.connection.updateMany({
            where: { id: payment.connectionId, status: { in: ["active", "hired"] } },
            data: { status: "refunded" },
          });
        }
        await transaction.auditLog.create({
          data: {
            action: "payment.refund.stripe",
            entity: "Payment",
            entityId: payment.id,
            userId: admin.id,
            metadata: JSON.stringify({ refundId: refund.id, amountMinor: refund.amount, currency: refund.currency }),
          },
        });
      });
      return redirectToPath("/admin?refund=success");
    }

    if (nextStatus === "succeeded") {
      await prisma.$transaction(async (transaction) => {
        await transaction.payment.updateMany({
          where: { id: payment.id, status: "refund_pending" },
          data: { status: "succeeded" },
        });
        await transaction.auditLog.create({
          data: {
            action: "payment.refund.failed",
            entity: "Payment",
            entityId: payment.id,
            userId: admin.id,
            metadata: JSON.stringify({ refundId: refund.id, providerStatus: refund.status }),
          },
        });
      });
      return errorResponse("Stripe did not complete the refund. The original payment remains successful.", 502);
    }

    await prisma.auditLog.create({
      data: {
        action: "payment.refund.pending",
        entity: "Payment",
        entityId: payment.id,
        userId: admin.id,
        metadata: JSON.stringify({ refundId: refund.id, providerStatus: refund.status }),
      },
    });
    return redirectToPath("/admin?refund=pending");
  } catch (error) {
    if (!refundRequestStarted) {
      await prisma.payment.updateMany({
        where: { id: payment.id, status: "refund_pending" },
        data: { status: "succeeded" },
      });
    }
    console.error("Could not reconcile Stripe refund:", error);
    return errorResponse(
      refundRequestStarted
        ? "Stripe has not confirmed the refund result. The payment remains pending; retrying is safe."
        : "Stripe did not approve this refund request.",
      502,
    );
  }
}

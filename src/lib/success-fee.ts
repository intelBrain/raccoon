import { Prisma } from "@prisma/client";
import { randomToken } from "./crypto";
import { prisma } from "./db";
import { FUNDS_FROZEN_MESSAGE, fundsAreFrozen } from "./funds-freeze";
import { parseJson } from "./json";
import { successFeeQuote } from "./direct-connect-fee-policy";
import { notify } from "./notify";
import { initializePaystack, paystackCheckoutUrl } from "./payments/paystack";
import { paystackIsConfigured } from "./project-loop";

function appUrl() {
  return (process.env.APP_URL || "http://127.0.0.1:3000").replace(/\/$/, "");
}

export async function openSuccessFee(input: {
  seekerId: string;
  employerId: string;
  targetKind: "job" | "project";
  targetId: string;
  label: string;
  paidMinor: number;
  currency: string;
}) {
  const quote = successFeeQuote(input.paidMinor, input.currency);
  if (!quote) return null;
  const where = {
    seekerId_targetKind_targetId: {
      seekerId: input.seekerId,
      targetKind: input.targetKind,
      targetId: input.targetId,
    },
  };
  const existing = await prisma.successFee.findUnique({ where });
  if (existing) return existing;
  try {
    const fee = await prisma.successFee.create({
      data: {
        seekerId: input.seekerId,
        employerId: input.employerId,
        targetKind: input.targetKind,
        targetId: input.targetId,
        label: input.label.slice(0, 160),
        paidMinor: quote.paidMinor,
        feeMinor: quote.feeMinor,
        currency: quote.currency,
        status: "due",
      },
    });
    await notify(
      input.seekerId,
      "Platform fee due",
      `Pay 5% of the amount you were paid for ${input.label}. Open your workspace to pay it.`,
      "email",
      true,
    ).catch(() => undefined);
    return fee;
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return prisma.successFee.findUnique({ where });
    }
    console.error("Success fee was not opened:", error instanceof Error ? error.message : "unknown");
    return null;
  }
}

export async function beginSuccessFeeCheckout(userId: string, email: string, feeId: string) {
  const fee = await prisma.successFee.findUnique({ where: { id: feeId }, include: { payment: true } });
  if (!fee || fee.seekerId !== userId) throw new Error("This platform fee was not found.");
  if (fee.status === "paid" || fee.payment?.status === "succeeded") {
    return { configured: true, authorizationUrl: null as string | null };
  }
  const payer = await prisma.user.findUnique({ where: { id: userId }, select: { attributes: true, status: true } });
  if (!payer || payer.status !== "active") throw new Error("An active talent account is required.");
  if (fundsAreFrozen(payer.attributes)) throw new Error(FUNDS_FROZEN_MESSAGE);
  const secret = process.env.PAYSTACK_SECRET_KEY ?? "";
  if (!paystackIsConfigured(secret)) return { configured: false, authorizationUrl: null as string | null };
  const pendingUrl = fee.payment?.status === "pending"
    ? parseJson<{ authorizationUrl?: string }>(fee.payment.metadataJson, {}).authorizationUrl
    : "";
  if (typeof pendingUrl === "string" && paystackCheckoutUrl(pendingUrl)) {
    return { configured: true, authorizationUrl: pendingUrl };
  }
  const checkout = await initializePaystack({
    secret,
    email,
    amountMinor: fee.feeMinor,
    currency: fee.currency,
    reference: `fee_${randomToken(12)}`,
    callbackUrl: `${appUrl()}/seeker?fee=paid#seeker-fees`,
  });
  if (fee.payment) {
    await prisma.payment.update({
      where: { id: fee.payment.id },
      data: {
        status: "pending",
        amountMinor: fee.feeMinor,
        currency: fee.currency,
        providerRef: checkout.reference,
        metadataJson: JSON.stringify({ authorizationUrl: checkout.authorizationUrl, paystackPhase: "awaiting_pin" }),
      },
    });
  } else {
    await prisma.payment.create({
      data: {
        userId,
        successFeeId: fee.id,
        provider: "paystack",
        method: "paystack",
        status: "pending",
        amountMinor: fee.feeMinor,
        currency: fee.currency,
        idempotencyKey: randomToken(16),
        providerRef: checkout.reference,
        metadataJson: JSON.stringify({ authorizationUrl: checkout.authorizationUrl, paystackPhase: "awaiting_pin" }),
      },
    });
  }
  await prisma.successFee.updateMany({ where: { id: fee.id, status: "due" }, data: { status: "pending" } });
  return { configured: true, authorizationUrl: checkout.authorizationUrl };
}

export async function completeSuccessFeePayment(input: {
  paymentId: string;
  successFeeId: string;
  reference: string;
  metadataJson: string;
}) {
  const metadata = parseJson<Record<string, unknown>>(input.metadataJson, {});
  const claimed = await prisma.$transaction(async (transaction) => {
    const updated = await transaction.payment.updateMany({
      where: { id: input.paymentId, status: "pending", provider: "paystack", successFeeId: input.successFeeId },
      data: {
        status: "succeeded",
        providerRef: input.reference,
        metadataJson: JSON.stringify({ ...metadata, paystackPhase: "verified" }),
      },
    });
    if (updated.count !== 1) return false;
    const feeUpdated = await transaction.successFee.updateMany({
      where: { id: input.successFeeId, status: { in: ["due", "pending"] } },
      data: { status: "paid", paidAt: new Date() },
    });
    if (feeUpdated.count !== 1) throw new Error("The platform fee is not awaiting payment.");
    return true;
  });
  if (!claimed) {
    const current = await prisma.payment.findUnique({ where: { id: input.paymentId } });
    if (current?.status === "succeeded") return "verified" as const;
    throw new Error("The platform fee could not be verified.");
  }
  const fee = await prisma.successFee.findUnique({ where: { id: input.successFeeId } });
  if (fee) {
    await notify(fee.seekerId, "Platform fee paid", `Your 5% fee for ${fee.label} is paid.`, "email", true).catch(() => undefined);
  }
  return "verified" as const;
}

export async function failSuccessFeePayment(paymentId: string, successFeeId: string) {
  await prisma.payment.updateMany({ where: { id: paymentId, status: "pending" }, data: { status: "failed" } });
  await prisma.successFee.updateMany({ where: { id: successFeeId, status: "pending" }, data: { status: "due" } });
  return "failed" as const;
}

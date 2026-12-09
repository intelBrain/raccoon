import { prisma } from "./db";
import { applicationBaseQuote } from "./direct-connect-fee-policy";
import { startCheckout, type PaymentMethod } from "./payments/orchestrator";
import { sendUserEmail } from "./email";
import { notifyPaymentEvent } from "./notify";
import { directConnectReceipt, receiptSerial } from "./receipt";
import { issueCertificate } from "./reports/issue";
import { letterheadLogo } from "./reports/letterhead";
import { qrPng } from "./reports/qr";
import { audit, track } from "./auth";
import { randomToken } from "./crypto";
import { refreshSeekerVerification } from "./verification";
import { isWalletBalanceReconciled } from "./wallet-policy";
import { parseJson } from "./json";
import { getDirectConnectOffer } from "@/lib/direct-connect-fee";
import { completeSuccessFeePayment, failSuccessFeePayment } from "@/lib/success-fee";
import { saveEscrowDestination } from "./escrow-accounts";
import { destinationLabel, isEscrowRail, type EscrowDestination } from "./escrow-rails";
import { FUNDS_FROZEN_MESSAGE, fundsAreFrozen } from "./funds-freeze";
import { mpesaCharge, mpesaSendMoneyNumber, normalizeMpesaReceipt } from "@/lib/payments/mpesa";
import { initializePaystack, paystackAmount } from "@/lib/payments/paystack";
import type { MpesaWebhookEvent } from "@/lib/payments/mpesa-webhook";

async function sendConnectionReceipt(connectionId: string) {
  try {
    const connection = await prisma.connection.findUnique({
      where: { id: connectionId },
      include: {
        seeker: { select: { email: true, name: true } },
        job: { select: { title: true } },
        project: { select: { title: true } },
        payment: { select: { id: true, amountMinor: true, currency: true, createdAt: true } },
      },
    });
    if (!connection?.payment) return;
    const paidAt = connection.paidAt ?? connection.payment.createdAt;
    const title = connection.job?.title ?? connection.project?.title ?? "Direct Connect";
    let verifyUrl: string | undefined;
    let qr: Buffer | undefined;
    try {
      const certificate = await issueCertificate({
        scope: "receipt",
        title: `Receipt ${receiptSerial(connection.payment.id)}`,
        ownerUserId: connection.seekerId,
        generatedAt: paidAt,
        payload: {
          kind: "receipt",
          paymentId: connection.payment.id,
          payer: connection.seeker.name,
          item: title,
          amountMinor: connection.payment.amountMinor,
          currency: connection.payment.currency,
        },
      });
      verifyUrl = certificate.verifyUrl;
      qr = await qrPng(verifyUrl, { on: "dark" });
    } catch (error) {
      console.error("Receipt was not signed", error instanceof Error ? error.message : "unknown");
    }
    const receipt = directConnectReceipt({
      paymentId: connection.payment.id,
      payerName: connection.seeker.name,
      title,
      amountMinor: connection.payment.amountMinor,
      currency: connection.payment.currency,
      paidAt,
      verifyUrl,
    });
    const logo = letterheadLogo();
    await sendUserEmail({
      to: connection.seeker.email,
      subject: receipt.subject,
      text: receipt.text,
      html: receipt.html,
      attachments: [
        ...(qr ? [{ filename: "receipt-qr.png", content: qr, cid: "receipt-qr", contentType: "image/png" }] : []),
        ...(logo ? [{ filename: "raccoon-logo.png", content: logo.bytes, cid: "receipt-logo", contentType: "image/png" }] : []),
      ],
    });
  } catch (error) {
    console.error("Direct Connect receipt was not emailed", error instanceof Error ? error.message : "unknown");
  }
}

export async function openRailFeeConnection(input: {
  seekerId: string;
  employerId: string;
  jobId?: string;
  projectId?: string;
  feeMinor: number;
  currency: string;
  pricingJson: string;
  destination: EscrowDestination;
  title: string;
}) {
  const payer = await prisma.user.findUnique({ where: { id: input.seekerId }, select: { attributes: true, status: true } });
  if (!payer || payer.status !== "active") throw new Error("An active talent account is required to connect.");
  if (fundsAreFrozen(payer.attributes)) throw new Error(FUNDS_FROZEN_MESSAGE);
  await saveEscrowDestination(input.seekerId, "send", input.destination);
  const connection = await prisma.connection.create({
    data: {
      seekerId: input.seekerId,
      employerId: input.employerId,
      jobId: input.jobId,
      projectId: input.projectId,
      status: "awaiting_confirmation",
      paidAt: new Date(),
      feeMinor: input.feeMinor,
      currency: input.currency,
      pricingJson: input.pricingJson,
    },
  });
  try {
    await prisma.payment.create({
      data: {
        userId: input.seekerId,
        connectionId: connection.id,
        provider: input.destination.rail,
        method: input.destination.rail,
        status: "pending",
        amountMinor: input.feeMinor,
        currency: input.currency,
        idempotencyKey: randomToken(16),
        metadataJson: JSON.stringify({ rail: input.destination, purpose: "direct_connect" }),
      },
    });
  } catch (error) {
    await prisma.connection.delete({ where: { id: connection.id } }).catch(() => undefined);
    throw error;
  }
  await notifyPaymentEvent(input.seekerId, "Fee received", `Your Direct Connect fee for ${input.title} was sent from ${destinationLabel(input.destination)}. A platform admin will confirm it.`);
  await sendConnectionReceipt(connection.id);
  await audit("connection.fee.rail", "Connection", connection.id, input.seekerId, { rail: input.destination.rail });
  return connection.id;
}

export async function createDirectConnect(input: {
  seekerId: string;
  jobId: string;
  method: PaymentMethod | "wallet" | "mpesa" | "paystack" | EscrowDestination["rail"];
  destination?: EscrowDestination;
  tier?: "free" | "plus" | "pro";
}) {
  const [job, seeker, offer] = await Promise.all([
    prisma.job.findUnique({ where: { id: input.jobId } }),
    prisma.user.findUnique({
      where: { id: input.seekerId },
      include: { wallet: true },
    }),
    getDirectConnectOffer(),
  ]);
  if (!offer.enabled) throw new Error("Direct Connect is not offered.");
  if (!job || job.deletedAt || job.status !== "open") {
    throw new Error("This job is no longer accepting Direct Connect requests.");
  }
  if (!seeker || seeker.deletedAt || seeker.status !== "active" || seeker.role !== "seeker") {
    throw new Error("An active talent account is required to connect.");
  }
  if (fundsAreFrozen(seeker.attributes)) throw new Error(FUNDS_FROZEN_MESSAGE);
  const quote = applicationBaseQuote(offer.baseFeeMinor, job.currency);
  if (!quote) throw new Error("This Direct Connect fee cannot be collected.");
  const existingConnection = await prisma.connection.findFirst({
    where: { seekerId: seeker.id, jobId: job.id, status: { in: ["pending_payment", "awaiting_confirmation", "awaiting_release", "held", "active", "hired"] } },
    include: { payment: true },
    orderBy: { createdAt: "desc" },
  });
  if (existingConnection?.paidAt && existingConnection.status !== "refunded") {
    return { connectionId: existingConnection.id, status: "active" as const, quote };
  }
    if (existingConnection?.status === "pending_payment" && existingConnection.payment?.status === "pending") {
    const payment = existingConnection.payment;
    if (payment.provider === "mpesa" && payment.method === "mpesa") {
      await prisma.payment.update({ where: { id: payment.id }, data: { status: "failed" } });
      await prisma.connection.update({ where: { id: existingConnection.id }, data: { status: "payment_failed" } });
    } else if (payment.provider === "paystack") {
      const metadata = parseJson<{ authorizationUrl?: string }>(payment.metadataJson, {});
      return {
        connectionId: existingConnection.id,
        status: "requires_action" as const,
        quote,
        checkout: {
          provider: "paystack",
          status: "requires_action" as const,
          redirectUrl: metadata.authorizationUrl || `/pay/paystack?connection=${encodeURIComponent(existingConnection.id)}`,
          providerRef: payment.providerRef ?? existingConnection.id,
        },
      };
    } else if (payment.method === "card" && payment.provider === "stripe" && payment.providerRef) {
      const metadata = parseJson<{ checkoutUrl?: string }>(payment.metadataJson, {});
      if (metadata.checkoutUrl) {
        return {
          connectionId: existingConnection.id,
          status: "requires_action" as const,
          quote,
          checkout: {
            provider: "stripe",
            status: "requires_action" as const,
            redirectUrl: metadata.checkoutUrl,
            providerRef: payment.providerRef,
          },
        };
      }
    } else if (
      payment.method === "card" &&
      payment.provider === "stripe_sandbox" &&
      payment.providerRef === `sandbox_card_${existingConnection.id}`
    ) {
      return {
        connectionId: existingConnection.id,
        status: "sandbox" as const,
        quote,
        checkout: {
          provider: "stripe_sandbox",
          status: "sandbox" as const,
          redirectUrl: `/pay/sandbox?ref=${encodeURIComponent(existingConnection.id)}&method=card`,
          providerRef: payment.providerRef,
        },
      };
    } else if (payment.provider !== "mpesa") {
      throw new Error("A payment for this job is already pending. Please wait for it to complete.");
    }
  }
  if (isEscrowRail(input.method) && (input.method !== "mpesa" || input.destination)) {
    if (!input.destination || input.destination.rail !== input.method) {
      throw new Error("Choose Skrill, PayPal, M-Pesa, or a bank account.");
    }
    const connectionId = await openRailFeeConnection({
      seekerId: seeker.id,
      employerId: job.employerId,
      jobId: job.id,
      feeMinor: quote.totalMinor,
      currency: quote.currency,
      pricingJson: JSON.stringify(quote),
      destination: input.destination,
      title: job.title,
    });
    return { connectionId, status: "requires_action" as const, quote };
  }

  if (input.method === "paystack") {
    const charge = paystackAmount(quote.totalMinor, quote.currency);
    if (!charge) throw new Error("This Direct Connect fee cannot be collected.");
    const secret = process.env.PAYSTACK_SECRET_KEY ?? "";
    const connection = await prisma.connection.create({
      data: {
        seekerId: seeker.id,
        employerId: job.employerId,
        jobId: job.id,
        status: "pending_payment",
        feeMinor: charge.amountMinor,
        currency: charge.currency,
        pricingJson: JSON.stringify(quote),
      },
    });
    const callbackUrl = `${(process.env.APP_URL || "http://127.0.0.1:3000").replace(/\/$/, "")}/pay/paystack?connection=${encodeURIComponent(connection.id)}`;
    try {
      const checkout = await initializePaystack({
        secret,
        email: seeker.email,
        amountMinor: charge.amountMinor,
        currency: charge.currency,
        reference: connection.id,
        callbackUrl,
      });
      await prisma.payment.create({
        data: {
          userId: seeker.id,
          connectionId: connection.id,
          provider: "paystack",
          method: "paystack",
          status: "pending",
          amountMinor: charge.amountMinor,
          currency: charge.currency,
          idempotencyKey: randomToken(16),
          providerRef: checkout.reference,
          metadataJson: JSON.stringify({ authorizationUrl: checkout.authorizationUrl, paystackPhase: "awaiting_pin" }),
        },
      });
      return {
        connectionId: connection.id,
        status: "requires_action" as const,
        quote,
        checkout: {
          provider: "paystack",
          status: "requires_action" as const,
          redirectUrl: checkout.authorizationUrl,
          providerRef: checkout.reference,
        },
      };
    } catch (error) {
      await prisma.connection.delete({ where: { id: connection.id } }).catch(() => undefined);
      throw error instanceof Error ? error : new Error("Direct Connect could not start the payment.");
    }
  }

  if (input.method === "mpesa") {
    const charge = mpesaCharge(quote.totalMinor);
    if (!charge) throw new Error("This Direct Connect fee cannot be collected by M-Pesa.");
    const connection = await prisma.connection.create({
      data: {
        seekerId: seeker.id,
        employerId: job.employerId,
        jobId: job.id,
        status: "pending_payment",
        feeMinor: charge.amountMinor,
        currency: charge.currency,
        pricingJson: JSON.stringify({ ...quote, mpesaTestCollection: charge }),
      },
    });
    try {
      await prisma.payment.create({
        data: {
          userId: seeker.id,
          connectionId: connection.id,
          provider: "mpesa",
          method: "mpesa",
          status: "pending",
          amountMinor: charge.amountMinor,
          currency: charge.currency,
          idempotencyKey: randomToken(16),
          metadataJson: JSON.stringify({
            quotedCurrency: quote.currency,
            payTo: mpesaSendMoneyNumber(),
            collection: "mpesa_send_money_test",
          }),
        },
      });
    } catch (error) {
      await prisma.connection.delete({ where: { id: connection.id } });
      throw error;
    }
    return {
      connectionId: connection.id,
      status: "requires_action" as const,
      quote,
      checkout: {
        provider: "mpesa",
        status: "requires_action" as const,
        redirectUrl: `/pay/mpesa?connection=${encodeURIComponent(connection.id)}`,
        providerRef: connection.id,
      },
    };
  }

  const wallet = seeker.wallet;
  if (input.method === "wallet" && wallet) {
    if (wallet.currency.toUpperCase() !== quote.currency.toUpperCase()) {
      throw new Error("Your wallet currency does not match the connection fee currency.");
    }
    const ledger = await prisma.walletLedger.aggregate({
      where: { walletId: wallet.id },
      _sum: { amount: true },
    });
    const ledgerBalance = ledger._sum.amount ?? 0;
    if (!isWalletBalanceReconciled(wallet.balance, ledgerBalance)) {
      throw new Error("Your wallet balance needs reconciliation before it can be used.");
    }
    if (wallet.balance < quote.totalMinor) {
      throw new Error("Your wallet balance is not enough for this connection.");
    }
  } else if (input.method === "wallet") {
    throw new Error("Your wallet balance is not enough for this connection.");
  }

  const connection = await prisma.connection.create({
    data: {
      seekerId: seeker.id,
      employerId: job.employerId,
      jobId: job.id,
      status: "pending_payment",
      feeMinor: quote.totalMinor,
      currency: quote.currency,
      pricingJson: JSON.stringify(quote),
    },
  });

  if (input.method === "wallet" && wallet) {
    try {
      await prisma.$transaction(async (transaction) => {
        const debited = await transaction.wallet.updateMany({
          where: { id: wallet.id, currency: wallet.currency, balance: { gte: quote.totalMinor } },
          data: { balance: { decrement: quote.totalMinor } },
        });
        if (debited.count !== 1) throw new Error("Your wallet balance is not enough for this connection.");
        await transaction.walletLedger.create({
          data: {
            walletId: wallet.id,
            amount: -quote.totalMinor,
            kind: "connection_debit",
            reference: connection.id,
          },
        });
        await transaction.connection.update({
          where: { id: connection.id },
          data: { status: "awaiting_confirmation", paidAt: new Date() },
        });
        await transaction.payment.create({
          data: {
            userId: seeker.id,
            connectionId: connection.id,
            provider: "wallet",
            method: "wallet",
            status: "succeeded",
            amountMinor: quote.totalMinor,
            currency: quote.currency,
            idempotencyKey: randomToken(16),
            providerRef: `wallet_${connection.id}`,
          },
        });
      });
    } catch (error) {
      await prisma.connection.delete({ where: { id: connection.id } });
      throw error;
    }
    await notifyPaymentEvent(seeker.id, "Fee received", `Your Direct Connect fee for ${job.title} was received. A platform admin will confirm it.`);
    await sendConnectionReceipt(connection.id);
    await refreshSeekerVerification(seeker.id);
    await audit("connection.paid", "Connection", connection.id, seeker.id, { via: "wallet" });
    await track("connect", seeker.id, { jobId: job.id, via: "wallet" });
    return { connectionId: connection.id, status: "active" as const, quote };
  }

  if (input.method === "wallet") {
    throw new Error("Your wallet balance is not enough for this connection.");
  }

  let checkout;
  try {
    checkout = await startCheckout({
      amountMinor: quote.totalMinor,
      currency: quote.currency,
      method: input.method,
      email: seeker.email,
      reference: connection.id,
      description: `Raccoon Direct Connect: ${job.title}`,
      cancelPath: `/jobs/${job.slug}?payment=cancelled`,
      metadata: { connectionId: connection.id, userId: seeker.id },
    });
  } catch (error) {
    await prisma.$transaction(async (transaction) => {
      await transaction.connection.update({
        where: { id: connection.id },
        data: { status: "payment_failed" },
      });
      await transaction.payment.create({
        data: {
          userId: seeker.id,
          connectionId: connection.id,
          provider: "stripe",
          method: input.method,
          status: "failed",
          amountMinor: quote.totalMinor,
          currency: quote.currency,
          idempotencyKey: randomToken(16),
          metadataJson: JSON.stringify({ quote, failure: "checkout_session_creation" }),
        },
      });
    });
    throw error;
  }

  await prisma.payment.create({
    data: {
      userId: seeker.id,
      connectionId: connection.id,
      provider: checkout.provider,
      method: input.method,
      status: "pending",
      amountMinor: quote.totalMinor,
      currency: quote.currency,
      idempotencyKey: randomToken(16),
      providerRef: checkout.providerRef,
      metadataJson: JSON.stringify({ quote, checkoutUrl: checkout.redirectUrl }),
    },
  });

  return { connectionId: connection.id, status: checkout.status, quote, checkout };
}

export async function fulfillPayment(providerRef: string) {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Sandbox payment fulfillment is disabled in production.");
  }
  const payment = await prisma.payment.findFirst({ where: { providerRef } });
  if (!payment) throw new Error("Payment not found");
  if (payment.status === "succeeded") return payment;
  const claimed = await prisma.$transaction(async (transaction) => {
    const updated = await transaction.payment.updateMany({
      where: { id: payment.id, status: "pending" },
      data: { status: "succeeded" },
    });
    if (updated.count !== 1) return false;
    if (payment.connectionId) {
      await transaction.connection.update({
        where: { id: payment.connectionId },
        data: { status: "awaiting_confirmation", paidAt: new Date() },
      });
    }
    return true;
  });
  if (!claimed) return prisma.payment.findUniqueOrThrow({ where: { id: payment.id } });
  if (payment.connectionId) {
    const connection = await prisma.connection.findUniqueOrThrow({ where: { id: payment.connectionId } });
    await notifyPaymentEvent(connection.seekerId, "Fee received", "Your Direct Connect fee was received. A platform admin will confirm it.");
    await sendConnectionReceipt(connection.id);
    await notifyPaymentEvent(connection.employerId, "Fee received", "A talent paid a Direct Connect fee. The platform still has to confirm it.");
    await refreshSeekerVerification(connection.seekerId);
    await track("connect", payment.userId, { via: payment.provider });
  }
  return prisma.payment.findUniqueOrThrow({ where: { id: payment.id } });
}

export async function fulfillStripeCheckoutPayment(input: {
  sessionId: string;
  connectionId: string;
  userId: string;
  amountMinor: number;
  currency: string;
}) {
  const payment = await prisma.payment.findFirst({
    where: {
      provider: "stripe",
      providerRef: input.sessionId,
      connectionId: input.connectionId,
      userId: input.userId,
      method: "card",
    },
  });
  if (!payment) throw new Error("The Stripe checkout session does not match a pending Raccoon payment.");
  if (payment.amountMinor !== input.amountMinor || payment.currency.toLowerCase() !== input.currency.toLowerCase()) {
    throw new Error("The Stripe checkout amount or currency does not match the stored payment.");
  }
  // A checkout retry can arrive after a subsequent refund. Never reopen the connection.
  if (["succeeded", "refund_pending", "refunded"].includes(payment.status)) return payment;
  const connectionId = payment.connectionId;
  if (payment.status !== "pending" || !connectionId) {
    throw new Error("The Stripe payment is not in a fulfillable state.");
  }

  const claimed = await prisma.$transaction(async (transaction) => {
    const updated = await transaction.payment.updateMany({
      where: { id: payment.id, status: "pending" },
      data: { status: "succeeded" },
    });
    if (updated.count !== 1) return false;
    const connectionUpdated = await transaction.connection.updateMany({
      where: { id: connectionId, status: "pending_payment" },
      data: { status: "awaiting_confirmation", paidAt: new Date() },
    });
    if (connectionUpdated.count !== 1) {
      throw new Error("The Direct Connect is not pending payment.");
    }
    return true;
  });
  if (!claimed) {
    const currentPayment = await prisma.payment.findUniqueOrThrow({ where: { id: payment.id } });
    if (!["succeeded", "refund_pending", "refunded"].includes(currentPayment.status)) {
      throw new Error("The Stripe payment could not be claimed for fulfillment.");
    }
    return currentPayment;
  }

  const connection = await prisma.connection.findUniqueOrThrow({ where: { id: connectionId } });
  await notifyPaymentEvent(connection.seekerId, "Fee received", "Your Direct Connect fee was received. A platform admin will confirm it.");
  await sendConnectionReceipt(connection.id);
  await notifyPaymentEvent(connection.employerId, "Fee received", "A talent paid a Direct Connect fee. The platform still has to confirm it.");
  await refreshSeekerVerification(connection.seekerId);
  await track("connect", payment.userId, { via: payment.provider });
  return prisma.payment.findUniqueOrThrow({ where: { id: payment.id } });
}

export async function submitMpesaReceipt(userId: string, connectionId: string, receipt: string) {
  const code = normalizeMpesaReceipt(receipt);
  if (!code) throw new Error("Enter the 10-character M-Pesa confirmation code. Do not enter your M-Pesa PIN.");
  const payment = await prisma.payment.findFirst({
    where: { connectionId, userId, provider: "mpesa", method: "mpesa", status: "pending" },
    select: { id: true, metadataJson: true },
  });
  if (!payment) throw new Error("There is no M-Pesa payment waiting for a receipt.");
  const duplicate = await prisma.payment.findFirst({
    where: { provider: "mpesa", providerRef: code, id: { not: payment.id } },
    select: { id: true },
  });
  if (duplicate) throw new Error("That M-Pesa confirmation code is already recorded.");
  const metadata = parseJson<Record<string, unknown>>(payment.metadataJson, {});
  await prisma.payment.update({
    where: { id: payment.id },
    data: {
      providerRef: code,
      metadataJson: JSON.stringify({ ...metadata, receiptSubmittedAt: new Date().toISOString() }),
    },
  });
}

export async function confirmMpesaReceipt(paymentId: string, adminId: string) {
  const payment = await prisma.payment.findUnique({ where: { id: paymentId } });
  if (!payment || payment.provider !== "mpesa" || payment.method !== "mpesa") {
    throw new Error("This is not a pending M-Pesa payment.");
  }
  if (!normalizeMpesaReceipt(payment.providerRef ?? "")) throw new Error("Record the M-Pesa confirmation code before confirming it.");
  if (payment.status !== "pending" || !payment.connectionId) throw new Error("This M-Pesa payment is not awaiting confirmation.");
  const connectionId = payment.connectionId;
  const claimed = await prisma.$transaction(async (transaction) => {
    const updated = await transaction.payment.updateMany({
      where: { id: payment.id, status: "pending", provider: "mpesa", providerRef: payment.providerRef },
      data: { status: "succeeded" },
    });
    if (updated.count !== 1) return false;
    const connectionUpdated = await transaction.connection.updateMany({
      where: { id: connectionId, status: "pending_payment", currency: payment.currency, feeMinor: payment.amountMinor },
      data: { status: "awaiting_confirmation", paidAt: new Date() },
    });
    if (connectionUpdated.count !== 1) throw new Error("The Direct Connect is not pending payment.");
    await transaction.auditLog.create({
      data: {
        action: "payment.mpesa.confirmed",
        entity: "Payment",
        entityId: payment.id,
        userId: adminId,
        metadata: JSON.stringify({ amountMinor: payment.amountMinor, currency: payment.currency }),
      },
    });
    return true;
  });
  if (!claimed) throw new Error("The M-Pesa payment could not be confirmed.");
  const connection = await prisma.connection.findUniqueOrThrow({ where: { id: connectionId } });
  await notifyPaymentEvent(connection.seekerId, "Fee received", "Your Direct Connect fee was received. A platform admin will confirm it.");
  await sendConnectionReceipt(connection.id);
  await notifyPaymentEvent(connection.employerId, "Fee received", "A talent paid a Direct Connect fee. The platform still has to confirm it.");
  await refreshSeekerVerification(connection.seekerId);
  await track("connect", payment.userId, { via: "mpesa" });
}

const MPESA_PHASE_RANK = { awaiting_pin: 0, pin_entered: 1, authenticated: 2, verified: 3 } as const;

export async function advanceMpesaWebhook(event: MpesaWebhookEvent) {
  const payment = await prisma.payment.findFirst({
    where: { connectionId: event.connectionId, provider: "mpesa", method: "mpesa" },
  });
  if (!payment) throw new Error("No matching M-Pesa payment.");
  if (payment.amountMinor !== event.amountMinor || payment.currency.toUpperCase() !== event.currency) {
    throw new Error("The webhook amount or currency does not match the payment.");
  }
  if (payment.status === "succeeded") return "verified" as const;
  if (payment.status !== "pending" || !payment.connectionId) throw new Error("The M-Pesa payment is not pending.");
  const metadata = parseJson<Record<string, unknown>>(payment.metadataJson, {});
  const connectionId = payment.connectionId;

  if (event.status === "failed") {
    await prisma.$transaction(async (transaction) => {
      await transaction.payment.updateMany({
        where: { id: payment.id, status: "pending" },
        data: { status: "failed", metadataJson: JSON.stringify({ ...metadata, mpesaPhase: "failed" }) },
      });
      await transaction.connection.updateMany({
        where: { id: connectionId, status: "pending_payment" },
        data: { status: "payment_failed" },
      });
    });
    return "failed" as const;
  }

  if (event.status === "pin_accepted" || event.status === "authenticated") {
    const phase = event.status === "pin_accepted" ? "pin_entered" : "authenticated";
    const current = typeof metadata.mpesaPhase === "string" ? metadata.mpesaPhase : "awaiting_pin";
    const currentRank = current in MPESA_PHASE_RANK ? MPESA_PHASE_RANK[current as keyof typeof MPESA_PHASE_RANK] : 0;
    if (MPESA_PHASE_RANK[phase] > currentRank) {
      await prisma.payment.updateMany({
        where: { id: payment.id, status: "pending" },
        data: { metadataJson: JSON.stringify({ ...metadata, mpesaPhase: phase }) },
      });
    }
    return phase;
  }

  const receipt = normalizeMpesaReceipt(event.receipt ?? "");
  if (!receipt) throw new Error("A succeeded M-Pesa webhook must include the receipt reference.");
  const duplicate = await prisma.payment.findFirst({
    where: { provider: "mpesa", providerRef: receipt, id: { not: payment.id } },
    select: { id: true },
  });
  if (duplicate) throw new Error("That M-Pesa receipt is already recorded.");
  const claimed = await prisma.$transaction(async (transaction) => {
    const updated = await transaction.payment.updateMany({
      where: { id: payment.id, status: "pending", provider: "mpesa" },
      data: {
        status: "succeeded",
        providerRef: receipt,
        metadataJson: JSON.stringify({ ...metadata, mpesaPhase: "verified", webhookAuthenticatedAt: new Date().toISOString() }),
      },
    });
    if (updated.count !== 1) return false;
    const connectionUpdated = await transaction.connection.updateMany({
      where: { id: connectionId, status: "pending_payment", currency: payment.currency, feeMinor: payment.amountMinor },
      data: { status: "awaiting_confirmation", paidAt: new Date() },
    });
    if (connectionUpdated.count !== 1) throw new Error("The Direct Connect is not pending payment.");
    await transaction.auditLog.create({
      data: {
        action: "payment.mpesa.webhook_verified",
        entity: "Payment",
        entityId: payment.id,
        metadata: JSON.stringify({ amountMinor: payment.amountMinor, currency: payment.currency }),
      },
    });
    return true;
  });
  if (!claimed) {
    const current = await prisma.payment.findUniqueOrThrow({ where: { id: payment.id } });
    if (current.status === "succeeded") return "verified" as const;
    throw new Error("The M-Pesa payment could not be verified.");
  }
  const connection = await prisma.connection.findUniqueOrThrow({ where: { id: connectionId } });
  await notifyPaymentEvent(connection.seekerId, "Fee received", "Your Direct Connect fee was received. A platform admin will confirm it.");
  await sendConnectionReceipt(connection.id);
  await notifyPaymentEvent(connection.employerId, "Fee received", "A talent paid a Direct Connect fee. The platform still has to confirm it.");
  await refreshSeekerVerification(connection.seekerId);
  await track("connect", payment.userId, { via: "mpesa" });
  return "verified" as const;
}

export function mpesaPhase(status: string, metadataJson: string | null) {
  if (status === "succeeded") return "verified";
  if (status === "failed") return "failed";
  const metadata = parseJson<Record<string, unknown>>(metadataJson, {});
  const phase = metadata.mpesaPhase;
  if (phase === "pin_entered" || phase === "authenticated" || phase === "verified" || phase === "failed") return phase;
  return "awaiting_pin";
}

export function paystackPhase(status: string) {
  if (status === "succeeded") return "verified";
  if (status === "failed") return "failed";
  return "awaiting_pin";
}

export async function fulfillPaystackPayment(input: { reference: string; amountMinor: number; currency: string }) {
  const payment = await prisma.payment.findFirst({
    where: { provider: "paystack", OR: [{ providerRef: input.reference }, { connectionId: input.reference }] },
  });
  if (!payment) throw new Error("No matching Direct Connect payment.");
  if (payment.amountMinor !== input.amountMinor || payment.currency.toUpperCase() !== input.currency.toUpperCase()) {
    throw new Error("The Direct Connect amount or currency does not match the payment.");
  }
  if (payment.successFeeId) {
    if (payment.status === "succeeded") return "verified" as const;
    if (payment.status !== "pending") throw new Error("The platform fee is not pending.");
    return completeSuccessFeePayment({
      paymentId: payment.id,
      successFeeId: payment.successFeeId,
      reference: input.reference,
      metadataJson: payment.metadataJson,
    });
  }
  if (payment.status === "succeeded") return "verified" as const;
  if (payment.status !== "pending" || !payment.connectionId) throw new Error("The Direct Connect payment is not pending.");
  const connectionId = payment.connectionId;
  const metadata = parseJson<Record<string, unknown>>(payment.metadataJson, {});
  const claimed = await prisma.$transaction(async (transaction) => {
    const updated = await transaction.payment.updateMany({
      where: { id: payment.id, status: "pending", provider: "paystack" },
      data: {
        status: "succeeded",
        providerRef: input.reference,
        metadataJson: JSON.stringify({ ...metadata, paystackPhase: "verified" }),
      },
    });
    if (updated.count !== 1) return false;
    const connectionUpdated = await transaction.connection.updateMany({
      where: { id: connectionId, status: "pending_payment", currency: payment.currency, feeMinor: payment.amountMinor },
      data: { status: "awaiting_confirmation", paidAt: new Date() },
    });
    if (connectionUpdated.count !== 1) throw new Error("The Direct Connect is not pending payment.");
    await transaction.auditLog.create({
      data: {
        action: "payment.paystack.webhook_verified",
        entity: "Payment",
        entityId: payment.id,
        metadata: JSON.stringify({ amountMinor: payment.amountMinor, currency: payment.currency }),
      },
    });
    return true;
  });
  if (!claimed) {
    const current = await prisma.payment.findUniqueOrThrow({ where: { id: payment.id } });
    if (current.status === "succeeded") return "verified" as const;
    throw new Error("The Direct Connect payment could not be verified.");
  }
  const connection = await prisma.connection.findUniqueOrThrow({ where: { id: connectionId } });
  await notifyPaymentEvent(connection.seekerId, "Fee received", "Your Direct Connect fee was received. A platform admin will confirm it.");
  await sendConnectionReceipt(connection.id);
  await notifyPaymentEvent(connection.employerId, "Fee received", "A talent paid a Direct Connect fee. The platform still has to confirm it.");
  await refreshSeekerVerification(connection.seekerId);
  await track("connect", payment.userId, { via: "paystack" });
  return "verified" as const;
}

export async function failPaystackPayment(reference: string) {
  const payment = await prisma.payment.findFirst({
    where: { provider: "paystack", status: "pending", OR: [{ providerRef: reference }, { connectionId: reference }] },
  });
  if (payment?.successFeeId) return failSuccessFeePayment(payment.id, payment.successFeeId);
  if (!payment?.connectionId) return "failed" as const;
  await prisma.payment.updateMany({ where: { id: payment.id, status: "pending" }, data: { status: "failed" } });
  await prisma.connection.updateMany({ where: { id: payment.connectionId, status: "pending_payment" }, data: { status: "payment_failed" } });
  return "failed" as const;
}


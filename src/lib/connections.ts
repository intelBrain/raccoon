import { prisma } from "./db";
import { demandFromViews, quoteConnection } from "./pricing";
import { startCheckout, type PaymentMethod } from "./payments/orchestrator";
import { notify } from "./notify";
import { audit, track } from "./auth";
import { randomToken } from "./crypto";
import { refreshSeekerVerification } from "./verification";
import { isWalletBalanceReconciled } from "./wallet-policy";
import { parseJson } from "./json";
import { getBlackNovemberPromo } from "@/lib/promo";

export async function createDirectConnect(input: {
  seekerId: string;
  jobId: string;
  method: PaymentMethod | "wallet";
  tier?: "free" | "plus" | "pro";
}) {
  const [job, seeker, promo] = await Promise.all([
    prisma.job.findUnique({ where: { id: input.jobId } }),
    prisma.user.findUnique({
      where: { id: input.seekerId },
      include: { wallet: true, subscriptions: true },
    }),
    getBlackNovemberPromo(),
  ]);
  if (!job || job.deletedAt || job.status !== "open") {
    throw new Error("This job is no longer accepting Direct Connect requests.");
  }
  if (!seeker || seeker.deletedAt || seeker.status !== "active" || seeker.role !== "seeker") {
    throw new Error("An active job seeker account is required to connect.");
  }
  if (seeker.kycStatus !== "verified") {
    throw new Error("Identity review must be completed before using Direct Connect.");
  }
  const quote = quoteConnection({
    seniority: job.experienceLevel,
    location: job.location.includes("KE") ? "KE" : job.remote === "remote" ? "remote" : "US",
    demand: demandFromViews(job.views),
    userTier: seeker.subscriptions.some((s) => s.status === "active" && s.plan === "pro")
      ? "pro"
      : (input.tier ?? "free"),
    currency: seeker.currency,
    promo,
  });
  const existingConnection = await prisma.connection.findFirst({
    where: { seekerId: seeker.id, jobId: job.id, status: { in: ["pending_payment", "active", "hired"] } },
    include: { payment: true },
    orderBy: { createdAt: "desc" },
  });
  if (existingConnection?.paidAt && existingConnection.status !== "refunded") {
    return { connectionId: existingConnection.id, status: "active" as const, quote };
  }
  if (existingConnection?.status === "pending_payment" && existingConnection.payment?.status === "pending") {
    const payment = existingConnection.payment;
    if (payment.method === "card" && payment.provider === "stripe" && payment.providerRef) {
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
    }
    if (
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
    }
    throw new Error("A payment for this job is already pending. Please wait for it to complete.");
  }
  const wallet = seeker.wallet;
  if (input.method === "wallet" && wallet) {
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
          where: { id: wallet.id, balance: { gte: quote.totalMinor } },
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
          data: { status: "active", paidAt: new Date() },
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
    await notify(job.employerId, "New Direct Connect", `${seeker.name} unlocked a connection on ${job.title}.`, "email");
    await notify(seeker.id, "Connection unlocked", `You can now message the employer for ${job.title}.`, "email");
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
        data: { status: "active", paidAt: new Date() },
      });
    }
    return true;
  });
  if (!claimed) return prisma.payment.findUniqueOrThrow({ where: { id: payment.id } });
  if (payment.connectionId) {
    const connection = await prisma.connection.findUniqueOrThrow({ where: { id: payment.connectionId } });
    await notify(connection.seekerId, "Payment confirmed", "Your Direct Connect is now active.", "email");
    await notify(connection.employerId, "Paid introduction", "A seeker completed Direct Connect.", "email");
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
  if (payment.status === "succeeded") return payment;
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
      data: { status: "active", paidAt: new Date() },
    });
    if (connectionUpdated.count !== 1) {
      throw new Error("The Direct Connect is not pending payment.");
    }
    return true;
  });
  if (!claimed) {
    const currentPayment = await prisma.payment.findUniqueOrThrow({ where: { id: payment.id } });
    if (currentPayment.status !== "succeeded") {
      throw new Error("The Stripe payment could not be claimed for fulfillment.");
    }
    return currentPayment;
  }

  const connection = await prisma.connection.findUniqueOrThrow({ where: { id: connectionId } });
  await notify(connection.seekerId, "Payment confirmed", "Your Direct Connect is now active.", "email");
  await notify(connection.employerId, "Paid introduction", "A seeker completed Direct Connect.", "email");
  await refreshSeekerVerification(connection.seekerId);
  await track("connect", payment.userId, { via: payment.provider });
  return prisma.payment.findUniqueOrThrow({ where: { id: payment.id } });
}


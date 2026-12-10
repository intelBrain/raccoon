import "server-only";
import { prisma } from "@/lib/db";
import { cachedRead, dropRead } from "@/lib/read-cache";
import { paystackIsConfigured } from "@/lib/project-loop";
import { initializePaystack, paystackCheckoutUrl, verifyPaystackTransaction } from "@/lib/payments/paystack";
import { randomToken } from "@/lib/crypto";
import {
  addPlanMonths,
  defaultSubscriptionProgram,
  isSubscriptionPlanId,
  readSubscriptionProgram,
  subscriptionDecision,
  type SubscriptionPlanId,
  type SubscriptionProgram,
} from "@/lib/subscription-plans";

export const SUBSCRIPTION_KEY = "talent_subscription";

export async function getSubscriptionProgram(): Promise<SubscriptionProgram> {
  return cachedRead("subscription-program", 60_000, readStoredSubscriptionProgram);
}

async function readStoredSubscriptionProgram(): Promise<SubscriptionProgram> {
  const defaults = defaultSubscriptionProgram();
  const flag = await prisma.featureFlag.findUnique({ where: { key: SUBSCRIPTION_KEY } });
  if (!flag) return defaults;
  return readSubscriptionProgram(flag.payload, flag.enabled) ?? defaults;
}

export async function saveSubscriptionProgram(program: SubscriptionProgram, actorId: string) {
  const payload = JSON.stringify({
    plans: program.plans.map((plan) => ({
      id: plan.id,
      priceMinor: plan.priceMinor,
      applicationLimit: plan.applicationLimit,
      enabled: plan.enabled,
    })),
  });
  return prisma.$transaction(async (transaction) => {
    const flag = await transaction.featureFlag.upsert({
      where: { key: SUBSCRIPTION_KEY },
      update: { enabled: program.enabled, payload },
      create: { key: SUBSCRIPTION_KEY, enabled: program.enabled, payload },
    });
    await transaction.auditLog.create({
      data: {
        action: "subscription.program.updated",
        entity: "FeatureFlag",
        entityId: flag.id,
        userId: actorId,
        metadata: JSON.stringify({
          enabled: program.enabled,
          plans: program.plans.map((plan) => ({ id: plan.id, priceMinor: plan.priceMinor, applicationLimit: plan.applicationLimit, enabled: plan.enabled })),
        }),
      },
    });
    return program;
  }).finally(() => {
    dropRead("subscription-program");
  });
}

export async function readSubscriptionAccess(userId: string, now = new Date()) {
  const program = await getSubscriptionProgram();
  const subscription = await prisma.subscription.findFirst({
    where: { userId, status: "active" },
    orderBy: { createdAt: "desc" },
  });
  const plan = subscription ? program.plans.find((item) => item.id === subscription.plan) ?? null : null;
  const used = subscription?.renewsAt
    ? await prisma.projectApplication.count({
        where: {
          seekerId: userId,
          status: { not: "invited" },
          createdAt: { gte: subscription.createdAt, lt: subscription.renewsAt },
        },
      })
    : 0;
  const decision = subscriptionDecision({
    programEnabled: program.enabled,
    subscribed: Boolean(subscription),
    planEnabled: Boolean(plan?.enabled),
    applicationLimit: plan?.applicationLimit ?? 0,
    renewsAt: subscription?.renewsAt ?? null,
    used,
    now,
  });
  return {
    ...decision,
    programEnabled: program.enabled,
    planLabel: plan?.label ?? null,
    renewsAt: subscription?.renewsAt?.toISOString() ?? null,
    limit: plan?.applicationLimit ?? 0,
  };
}

function subscriptionMetadata(payment: { metadataJson: string }) {
  try {
    const value = JSON.parse(payment.metadataJson) as { kind?: unknown; plan?: unknown; months?: unknown; applicationLimit?: unknown };
    if (value.kind !== "subscription" || typeof value.plan !== "string" || !isSubscriptionPlanId(value.plan)) return null;
    const months = Number(value.months);
    if (!Number.isInteger(months) || months < 1 || months > 12) return null;
    return { plan: value.plan, months };
  } catch {
    return null;
  }
}

export async function failSubscriptionPayment(reference: string) {
  const payment = await prisma.payment.findFirst({ where: { providerRef: reference, status: "pending" } });
  if (!payment || !subscriptionMetadata(payment)) return "ignored" as const;
  await prisma.payment.updateMany({ where: { id: payment.id, status: "pending" }, data: { status: "failed" } });
  return "failed" as const;
}

export async function activateSubscriptionPayment(reference: string, expected?: { amountMinor: number; currency: string }) {
  const payment = await prisma.payment.findFirst({ where: { providerRef: reference } });
  const meta = payment ? subscriptionMetadata(payment) : null;
  if (!payment || !meta) return "ignored" as const;
  if (expected && (expected.amountMinor !== payment.amountMinor || expected.currency !== payment.currency)) return "mismatch" as const;
  if (payment.status === "succeeded") return "already" as const;
  if (payment.status !== "pending") return "ignored" as const;
  const now = new Date();
  await prisma.$transaction(async (transaction) => {
    const updated = await transaction.payment.updateMany({
      where: { id: payment.id, status: "pending" },
      data: { status: "succeeded" },
    });
    if (updated.count !== 1) return;
    await transaction.subscription.updateMany({
      where: { userId: payment.userId, status: "active" },
      data: { status: "replaced" },
    });
    await transaction.subscription.create({
      data: {
        userId: payment.userId,
        plan: meta.plan,
        interval: meta.plan,
        status: "active",
        renewsAt: addPlanMonths(now, meta.months),
      },
    });
    await transaction.auditLog.create({
      data: {
        action: "subscription.started",
        entity: "Payment",
        entityId: payment.id,
        userId: payment.userId,
        metadata: JSON.stringify({ plan: meta.plan, amountMinor: payment.amountMinor }),
      },
    });
  });
  return "subscription" as const;
}

export async function startTalentSubscription(input: {
  userId: string;
  email: string;
  planId: SubscriptionPlanId;
  callbackUrl: string;
}) {
  const program = await getSubscriptionProgram();
  if (!program.enabled) throw new Error("Subscriptions are not open.");
  const plan = program.plans.find((item) => item.id === input.planId && item.enabled);
  if (!plan) throw new Error("That plan is not available.");
  const current = await readSubscriptionAccess(input.userId);
  if (current.required && current.allow) throw new Error("You already have an active subscription.");
  const secret = process.env.PAYSTACK_SECRET_KEY ?? "";
  if (!paystackIsConfigured(secret)) return { configured: false as const, authorizationUrl: null };
  const reference = `sub_${randomToken(12)}`;
  const payment = await prisma.payment.create({
    data: {
      userId: input.userId,
      provider: "paystack",
      method: "card",
      status: "pending",
      amountMinor: plan.priceMinor,
      currency: "USD",
      providerRef: reference,
      idempotencyKey: reference,
      metadataJson: JSON.stringify({
        kind: "subscription",
        plan: plan.id,
        months: plan.months,
        applicationLimit: plan.applicationLimit,
      }),
    },
  });
  try {
    const checkout = await initializePaystack({
      secret,
      email: input.email,
      amountMinor: plan.priceMinor,
      currency: "USD",
      reference,
      callbackUrl: input.callbackUrl,
    });
    if (!paystackCheckoutUrl(checkout.authorizationUrl)) throw new Error("Subscription checkout could not start.");
    return { configured: true as const, authorizationUrl: checkout.authorizationUrl };
  } catch (error) {
    await prisma.payment.updateMany({ where: { id: payment.id, status: "pending" }, data: { status: "failed" } });
    throw error;
  }
}

export async function completeSubscriptionReturn(reference: string, userId: string) {
  const payment = await prisma.payment.findFirst({ where: { providerRef: reference, userId } });
  const meta = payment ? subscriptionMetadata(payment) : null;
  if (!payment || !meta) return null;
  if (payment.status === "succeeded") return "active" as const;
  const secret = process.env.PAYSTACK_SECRET_KEY ?? "";
  const verified = await verifyPaystackTransaction(secret, reference);
  if (!verified || verified.amountMinor !== payment.amountMinor || verified.currency !== payment.currency) return null;
  await activateSubscriptionPayment(reference, { amountMinor: verified.amountMinor, currency: verified.currency });
  return "active" as const;
}

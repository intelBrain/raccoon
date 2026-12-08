import { prisma } from "@/lib/db";
import { audit } from "@/lib/auth";
import { AdminControlError, markMoneyResolved, releaseEscrowByAdmin, resolveStoredDispute } from "@/lib/admin-actions";
import { fundsAreFrozen, withFundsFrozen } from "@/lib/funds-freeze";
import { notify } from "@/lib/notify";
import { confirmEscrowRailPayment, ProjectError } from "@/lib/projects";
import type { DisputeResolutionKind } from "@/lib/admin-control";
import { cleanReason } from "@/lib/ops-board";

export class OpsError extends Error {}

function reasonOf(value: unknown) {
  const reason = cleanReason(typeof value === "string" ? value : "");
  if (!reason) throw new OpsError("Enter a reason of 8 to 500 characters.");
  return reason;
}

export async function noteResolvedAlert(actorId: string, kind: string, id: string, rawReason: unknown) {
  const reason = reasonOf(rawReason);
  try {
    const result = await markMoneyResolved(actorId, kind, id);
    await audit("finance.alert.note", kind === "escrow" ? "ProjectEscrow" : "Payment", id, actorId, { reason, changesMoney: false });
    return result;
  } catch (error) {
    if (error instanceof AdminControlError) throw new OpsError(error.message);
    throw error;
  }
}

export async function adjustWallet(actorId: string, userId: string, rawAmount: unknown, direction: string, rawReason: unknown) {
  const reason = reasonOf(rawReason);
  const amount = Number(typeof rawAmount === "string" ? rawAmount : "");
  if (!Number.isSafeInteger(amount) || amount <= 0 || amount > 100_000_000) {
    throw new OpsError("Enter a whole amount in minor units, from 1 to 100000000.");
  }
  if (direction !== "credit" && direction !== "debit") throw new OpsError("Choose credit or debit.");
  const account = await prisma.user.findFirst({
    where: { id: userId, deletedAt: null, role: { in: ["seeker", "employer"] } },
    select: { id: true },
  });
  if (!account) throw new OpsError("User account not found.");
  const delta = direction === "credit" ? amount : -amount;
  await prisma.$transaction(async (tx) => {
    const wallet = await tx.wallet.findUnique({ where: { userId } });
    if (!wallet) throw new OpsError("This user has no wallet.");
    if (wallet.balance + delta < 0) throw new OpsError("The debit is larger than the wallet balance. No balance was changed.");
    const updated = await tx.wallet.updateMany({
      where: { id: wallet.id, balance: wallet.balance, currency: wallet.currency },
      data: { balance: wallet.balance + delta },
    });
    if (updated.count !== 1) throw new OpsError("The wallet changed before this adjustment was saved. Submit it again.");
    await tx.walletLedger.create({
      data: { walletId: wallet.id, amount: delta, kind: "manual_adjustment", reference: reason.slice(0, 180) },
    });
    await tx.auditLog.create({
      data: {
        action: "accounts.adjustment",
        entity: "Wallet",
        entityId: wallet.id,
        userId: actorId,
        metadata: JSON.stringify({ accountUserId: userId, delta, currency: wallet.currency, previousBalance: wallet.balance, reason }),
      },
    });
  });
  return direction === "credit"
    ? "The wallet was credited. The ledger and audit log both record the reason."
    : "The wallet was debited. The ledger and audit log both record the reason.";
}

export async function issueInvoiceRecord(actorId: string, userId: string, paymentId: string, rawReason: unknown) {
  const reason = reasonOf(rawReason);
  const payment = await prisma.payment.findFirst({
    where: { id: paymentId, userId },
    select: { id: true, amountMinor: true, currency: true, status: true, providerRef: true },
  });
  if (!payment) throw new OpsError("Payment not found for this user.");
  await audit("accounts.invoice.issued", "Payment", payment.id, actorId, {
    accountUserId: userId,
    amountMinor: payment.amountMinor,
    currency: payment.currency,
    status: payment.status,
    providerRef: payment.providerRef,
    reason,
  });
  return "Invoice record saved in the audit log. No new charge was created.";
}

export async function setPaymentFlag(actorId: string, userId: string, paymentId: string, flagged: boolean, rawReason: unknown) {
  const reason = reasonOf(rawReason);
  const reviewStatus = flagged ? "suspended" : "clear";
  const updated = await prisma.payment.updateMany({
    where: { id: paymentId, userId },
    data: { reviewStatus },
  });
  if (updated.count !== 1) throw new OpsError("Payment not found for this user.");
  await audit("accounts.payment.flag", "Payment", paymentId, actorId, { accountUserId: userId, reviewStatus, reason });
  return flagged
    ? "The payment is flagged for billing review. The payment status and amount are unchanged."
    : "The billing flag was cleared. The payment status and amount are unchanged.";
}

export async function resolveLegalDispute(actorId: string, disputeId: string, resolution: string, rawReason: unknown, partialAmount?: unknown, partialCurrency?: unknown, alsoRelease = false) {
  const reason = reasonOf(rawReason);
  const allowed: DisputeResolutionKind[] = ["release", "refund", "partial", "close"];
  if (!allowed.includes(resolution as DisputeResolutionKind)) throw new OpsError("Choose release, refund, partial, or dismiss.");
  try {
    const result = await resolveStoredDispute(actorId, disputeId, {
      resolution: resolution as DisputeResolutionKind,
      partialAmount,
      partialCurrency,
      alsoRelease,
    });
    await audit("legal.dispute.reason", "Dispute", disputeId, actorId, { resolution, reason });
    return result;
  } catch (error) {
    if (error instanceof AdminControlError) throw new OpsError(error.message);
    throw error;
  }
}

export async function suspendForLegal(actorId: string, userId: string, rawReason: unknown) {
  const reason = reasonOf(rawReason);
  const account = await prisma.user.findFirst({
    where: { id: userId, deletedAt: null, role: { in: ["seeker", "employer"] } },
    select: { id: true, status: true },
  });
  if (!account) throw new OpsError("User account not found.");
  if (account.status === "suspended") throw new OpsError("This account is already suspended.");
  await prisma.$transaction(async (tx) => {
    await tx.user.update({ where: { id: account.id }, data: { status: "suspended" } });
    await tx.session.deleteMany({ where: { userId: account.id } });
    await tx.auditLog.create({
      data: {
        action: "legal.user.suspend",
        entity: "User",
        entityId: account.id,
        userId: actorId,
        metadata: JSON.stringify({ reason, previousStatus: account.status }),
      },
    });
  });
  return "The account is suspended and its sessions are closed.";
}

export async function cancelProjectForLegal(actorId: string, projectId: string, rawReason: unknown) {
  const reason = reasonOf(rawReason);
  const project = await prisma.project.findUnique({ where: { id: projectId }, select: { id: true, status: true, title: true } });
  if (!project) throw new OpsError("Project not found.");
  if (!["open", "accepted", "in_progress"].includes(project.status)) {
    throw new OpsError("Only an open or active project can be cancelled from Legal. Completed work was left unchanged.");
  }
  const updated = await prisma.project.updateMany({
    where: { id: project.id, status: project.status },
    data: { status: "cancelled", cancelledAt: new Date() },
  });
  if (updated.count !== 1) throw new OpsError("The project changed before it could be cancelled.");
  await audit("legal.project.cancel", "Project", project.id, actorId, { reason, previousStatus: project.status, title: project.title });
  return "The project is cancelled. Escrow was not released or refunded.";
}

export async function recordDataRequest(actorId: string, userId: string, kind: string, status: string, rawReason: unknown) {
  const reason = reasonOf(rawReason);
  if (kind !== "access" && kind !== "deletion") throw new OpsError("Choose access or deletion.");
  if (status !== "open" && status !== "closed") throw new OpsError("Choose open or closed.");
  const account = await prisma.user.findFirst({
    where: { id: userId, deletedAt: null },
    select: { id: true, email: true },
  });
  if (!account) throw new OpsError("User account not found.");
  await audit("legal.data_request", "User", account.id, actorId, { kind, status, email: account.email, reason });
  return status === "open" ? "The data request is recorded as open." : "The data request is recorded as closed.";
}

async function findMoneyAccount(rawId: string, actorId: string) {
  const key = rawId.trim().slice(0, 120);
  if (!key) throw new OpsError("Enter the user id or email.");
  if (key === actorId) throw new OpsError("You cannot freeze your own account.");
  const account = await prisma.user.findFirst({
    where: {
      deletedAt: null,
      role: { in: ["seeker", "employer"] },
      OR: [{ id: key }, { email: key.toLowerCase() }],
    },
    select: { id: true, email: true, name: true, status: true, attributes: true, role: true },
  });
  if (!account) throw new OpsError("Talent or business account not found.");
  if (account.id === actorId) throw new OpsError("You cannot freeze your own account.");
  return account;
}

export async function freezeMisbehavingAccount(actorId: string, userId: string, rawReason: unknown) {
  const reason = reasonOf(rawReason);
  const account = await findMoneyAccount(userId, actorId);
  if (account.status === "suspended" || account.status === "blocked") throw new OpsError("This account is already frozen.");
  await prisma.$transaction(async (tx) => {
    await tx.user.update({ where: { id: account.id }, data: { status: "suspended" } });
    await tx.session.deleteMany({ where: { userId: account.id } });
    await tx.auditLog.create({
      data: {
        action: "oversight.account.freeze",
        entity: "User",
        entityId: account.id,
        userId: actorId,
        metadata: JSON.stringify({ reason, previousStatus: account.status }),
      },
    });
  });
  await notify(account.id, "Account frozen", "Your account is frozen. You cannot sign in until the platform restores it.", "in-app", true);
  return `${account.email} is frozen and signed out.`;
}

export async function restoreMisbehavingAccount(actorId: string, userId: string, rawReason: unknown) {
  const reason = reasonOf(rawReason);
  const account = await findMoneyAccount(userId, actorId);
  if (account.status === "active") throw new OpsError("This account is already active.");
  await prisma.user.update({ where: { id: account.id }, data: { status: "active" } });
  await audit("oversight.account.restore", "User", account.id, actorId, { reason, previousStatus: account.status });
  await notify(account.id, "Account restored", "Your account can sign in again.", "in-app", true);
  return `${account.email} can sign in again.`;
}

export async function setFundsFrozen(actorId: string, userId: string, frozen: boolean, rawReason: unknown) {
  const reason = reasonOf(rawReason);
  const account = await findMoneyAccount(userId, actorId);
  if (fundsAreFrozen(account.attributes) === frozen) {
    throw new OpsError(frozen ? "These funds are already frozen." : "These funds are not frozen.");
  }
  await prisma.user.update({
    where: { id: account.id },
    data: { attributes: withFundsFrozen(account.attributes, frozen) },
  });
  await audit(frozen ? "oversight.funds.freeze" : "oversight.funds.thaw", "User", account.id, actorId, { reason });
  await notify(
    account.id,
    frozen ? "Funds frozen" : "Funds unfrozen",
    frozen
      ? "Your funds are frozen. You cannot send money until the platform unfreezes them."
      : "Your funds can move again.",
    "in-app",
    true,
  );
  return frozen ? `Funds for ${account.email} are frozen.` : `Funds for ${account.email} can move again.`;
}

export async function completeEscrowPayment(actorId: string, escrowId: string) {
  try {
    return await releaseEscrowByAdmin(actorId, escrowId);
  } catch (error) {
    if (error instanceof AdminControlError) throw new OpsError(error.message);
    throw error;
  }
}

export async function confirmIncomingEscrow(actorId: string, escrowId: string) {
  try {
    return await confirmEscrowRailPayment(actorId, escrowId);
  } catch (error) {
    if (error instanceof ProjectError) throw new OpsError(error.message);
    throw error;
  }
}

import "server-only";
import { fundsAreFrozen } from "./funds-freeze";
import type { Prisma } from "@prisma/client";
import {
  ADMIN_RELEASE_LABEL,
  COMMISSION_BPS_KEY,
  DEFAULT_COMMISSION_BPS,
  DEFAULT_NOTIFICATION_TEMPLATES,
  NOTIFICATION_TEMPLATE_KEYS,
  NOTIFICATION_TEMPLATES_KEY,
  PAYOUT_CURRENCIES_KEY,
  adminRefundDecision,
  adminReleaseDecision,
  deleteAccountDecision,
  forceCloseDecision,
  manualVerificationNoteDecision,
  markResolvedDecision,
  parseCommissionBps,
  parseDisputeReason,
  parseNotificationTemplates,
  parseOutcomeEdit,
  parsePartialSettlement,
  parsePayoutCurrencies,
  renderNotificationTemplate,
  resolveDisputeDecision,
  sanitizeAuditMetadata,
  type DisputeResolutionKind,
  type NotificationTemplate,
  type NotificationTemplateKey,
} from "@/lib/admin-control";
import { canPlatformAdminChangeAccountStatus, parseAccountStatus } from "@/lib/account-admin-policy";
import { prisma } from "@/lib/db";
import { smtpIsConfigured } from "@/lib/email";
import { notify } from "@/lib/notify";
import { creditTeamOutcome, notifyProjectReleased } from "@/lib/projects";
import { openSuccessFee } from "@/lib/success-fee";
import { asEscrowStatus, asProjectStatus, portfolioOutcome, portfolioSummary } from "@/lib/project-loop";

export class AdminControlError extends Error {}

type Actor = { id: string; role: string; department: string | null };

function metadata(value: unknown) {
  return JSON.stringify(sanitizeAuditMetadata(value));
}

function auditRow(userId: string, action: string, entity: string, entityId: string, details: unknown): Prisma.AuditLogUncheckedCreateInput {
  return { userId, action, entity, entityId, metadata: metadata(details) };
}

async function livePlatformAdminCount(client: Prisma.TransactionClient | typeof prisma = prisma) {
  return client.user.count({
    where: {
      role: "admin",
      deletedAt: null,
      OR: [{ department: null }, { department: "" }],
    },
  });
}

export async function setManagedAccountStatus(actor: Actor, userId: string, rawStatus: unknown) {
  const status = parseAccountStatus(rawStatus);
  if (!status) throw new AdminControlError("Choose active, suspended, or blocked.");
  if (actor.id === userId) throw new AdminControlError("You cannot change your own account status.");
  const target = await prisma.user.findFirst({
    where: { id: userId, deletedAt: null },
    select: { id: true, role: true, department: true },
  });
  if (!target || !canPlatformAdminChangeAccountStatus(actor.id, target)) {
    throw new AdminControlError("That account cannot be changed from this panel.");
  }
  await prisma.$transaction(async (tx) => {
    await tx.user.update({ where: { id: target.id }, data: { status } });
    if (status !== "active") await tx.session.deleteMany({ where: { userId: target.id } });
    await tx.auditLog.create({
      data: auditRow(actor.id, "admin.user.status", "User", target.id, { status, role: target.role }),
    });
  });
  return status === "active"
    ? "The account is active again. Verification and payments were not changed."
    : "The account is suspended and signed out. They cannot sign in until it is reinstated.";
}

export async function deleteManagedAccount(actor: Actor, userId: string, confirmEmail: string) {
  const target = await prisma.user.findUnique({ where: { id: userId } });
  if (!target) throw new AdminControlError("Account not found.");
  const actorIsPlatformAdmin = actor.role === "admin" && !actor.department;
  await prisma.$transaction(async (tx) => {
    const current = await tx.user.findUnique({ where: { id: userId } });
    if (!current) throw new AdminControlError("Account not found.");
    const decision = deleteAccountDecision({
      actorIsPlatformAdmin,
      target: {
        id: current.id,
        role: current.role,
        department: current.department,
        email: current.email,
        deletedAt: current.deletedAt ? current.deletedAt.toISOString() : null,
      },
      confirmEmail,
      livePlatformAdminCount: await livePlatformAdminCount(tx),
    });
    if (!decision.allow) throw new AdminControlError(decision.reason);
    await tx.user.update({
      where: { id: current.id },
      data: { deletedAt: new Date(), status: "blocked" },
    });
    await tx.session.deleteMany({ where: { userId: current.id } });
    await tx.auditLog.create({
      data: auditRow(actor.id, "admin.user.delete", "User", current.id, { role: current.role }),
    });
  });
  return "The account is deleted. They cannot sign in. Payments and projects stay on record.";
}

export async function saveVerificationNote(actor: Actor, userId: string, note: string) {
  const decision = manualVerificationNoteDecision({
    actorIsPlatformAdmin: actor.role === "admin" && !actor.department,
    note,
  });
  if (!decision.allow || decision.setsKyc || decision.createsCard) {
    throw new AdminControlError(decision.reason || "A verification note cannot change verification status or create an outcome card.");
  }
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, deletedAt: true, kycStatus: true },
  });
  if (!user || user.deletedAt) throw new AdminControlError("Account not found.");
  const cardsBefore = await prisma.portfolioItem.count({ where: { seekerId: user.id } });
  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: user.id },
      data: { adminVerificationNote: decision.note },
    });
    const after = await tx.user.findUnique({ where: { id: user.id }, select: { kycStatus: true } });
    if (!after || after.kycStatus !== user.kycStatus) {
      throw new AdminControlError("Verification status was not changed.");
    }
    const cardsAfter = await tx.portfolioItem.count({ where: { seekerId: user.id } });
    if (cardsAfter !== cardsBefore) throw new AdminControlError("No outcome card was created.");
    await tx.auditLog.create({
      data: auditRow(actor.id, "admin.user.verify_note", "User", user.id, { note: decision.note }),
    });
  });
  return decision.reason;
}

export async function forceCloseStoredProject(actorId: string, projectId: string) {
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    include: { escrow: true, portfolioItem: { select: { id: true } } },
  });
  if (!project) throw new AdminControlError("Project not found.");
  const escrowStatus = project.escrow ? asEscrowStatus(project.escrow.status) : null;
  const decision = forceCloseDecision({
    projectStatus: asProjectStatus(project.status),
    escrowStatus,
    hasPortfolio: Boolean(project.portfolioItem),
  });
  if (!decision.allow) throw new AdminControlError(decision.reason);
  if (decision.releasePayment) throw new AdminControlError("Force-close cannot release escrow.");
  if (decision.createPortfolio) throw new AdminControlError("Force-close cannot create an outcome card.");
  if (decision.nextEscrowStatus !== escrowStatus) throw new AdminControlError("Force-close cannot change escrow.");
  const cardsBefore = await prisma.portfolioItem.count({ where: { projectId: project.id } });
  await prisma.$transaction(async (tx) => {
    const updated = await tx.project.updateMany({
      where: { id: project.id, status: project.status },
      data: { status: decision.nextProjectStatus, cancelledAt: new Date() },
    });
    if (updated.count !== 1) throw new AdminControlError("This project could not be cancelled.");
    if (project.escrow) {
      const escrow = await tx.projectEscrow.findUnique({ where: { id: project.escrow.id }, select: { status: true } });
      if (!escrow || escrow.status !== project.escrow.status) {
        throw new AdminControlError("Escrow changed during force-close. Nothing was released.");
      }
    }
    const cardsAfter = await tx.portfolioItem.count({ where: { projectId: project.id } });
    if (cardsAfter !== cardsBefore) throw new AdminControlError("Force-close cannot create an outcome card.");
    await tx.auditLog.create({
      data: auditRow(actorId, "admin.project.force_close", "Project", project.id, {
        releasePayment: false,
        createPortfolio: false,
        escrowStatus: escrowStatus ?? "none",
      }),
    });
  });
  return decision.reason;
}

export async function releaseEscrowByAdmin(actorId: string, escrowId: string) {
  const escrow = await prisma.projectEscrow.findUnique({
    where: { id: escrowId },
    include: { project: true },
  });
  if (!escrow) throw new AdminControlError("Escrow not found.");
  const project = escrow.project;
  const decision = adminReleaseDecision({
    projectStatus: asProjectStatus(project.status),
    escrowStatus: asEscrowStatus(escrow.status),
    employerMarked: project.employerCompletedAt !== null,
    seekerMarked: project.seekerCompletedAt !== null,
    hasPortfolio: false,
  });
  if (!decision.allow || !decision.releasePayment || !decision.createPortfolio || decision.label !== ADMIN_RELEASE_LABEL) {
    throw new AdminControlError(decision.reason);
  }
  if (project.status !== "accepted" && project.status !== "in_progress") {
    throw new AdminControlError("Escrow can be released only while the project is accepted or in progress, after both sides have marked it complete.");
  }
  const seekerId = project.acceptedSeekerId;
  if (!seekerId) throw new AdminControlError("This project has no talent on the escrow.");
  const [talent, business] = await Promise.all([
    prisma.user.findUnique({ where: { id: seekerId }, select: { attributes: true } }),
    prisma.user.findUnique({ where: { id: project.employerId }, select: { attributes: true } }),
  ]);
  if (fundsAreFrozen(talent?.attributes) || fundsAreFrozen(business?.attributes)) {
    throw new AdminControlError("Funds on this escrow are frozen. Unfreeze the business and the talent before completing the payment.");
  }
  const now = new Date();
  await prisma.$transaction(async (tx) => {
    const escrowUpdated = await tx.projectEscrow.updateMany({
      where: { id: escrow.id, status: { in: ["awaiting_payment", "held", "failed"] } },
      data: {
        status: "released",
        releasedAt: now,
        releaseSource: "administrator",
        adminReleasedById: actorId,
      },
    });
    if (escrowUpdated.count !== 1) throw new AdminControlError("Escrow could not be released.");
    const projectUpdated = await tx.project.updateMany({
      where: { id: project.id, status: { in: ["accepted", "in_progress"] } },
      data: { status: "completed", completedAt: now },
    });
    if (projectUpdated.count !== 1) throw new AdminControlError("The project could not be marked complete.");
    const card = {
      seekerId,
      title: project.title,
      skills: project.skills,
      deliverablesSummary: portfolioSummary(project.deliverables),
      outcomeSummary: portfolioOutcome(project.deliverables, [project.employerOutcomeNote, project.seekerOutcomeNote]),
      completedAt: now,
    };
    const savedCard = await tx.portfolioItem.upsert({
      where: { projectId: project.id },
      create: { ...card, projectId: project.id },
      update: card,
    });
    await creditTeamOutcome(tx, project.id, savedCard.id, seekerId);
    await tx.auditLog.create({
      data: auditRow(actorId, "admin.escrow.release", "ProjectEscrow", escrow.id, {
        adminId: actorId,
        releaseSource: "administrator",
        label: ADMIN_RELEASE_LABEL,
        amountMinor: escrow.amountMinor,
        currency: escrow.currency,
        createPortfolio: true,
      }),
    });
  });
  await notifyProjectReleased(project.id, seekerId, project.employerId, project.title);
  await openSuccessFee({
    seekerId,
    employerId: project.employerId,
    targetKind: "project",
    targetId: project.id,
    label: project.title,
    paidMinor: escrow.amountMinor,
    currency: escrow.currency,
  });
  return "Released by an administrator. This is not a Paystack confirmation. An outcome card was created.";
}

async function refundEscrowRecord(actorId: string, escrowId: string) {
  const escrow = await prisma.projectEscrow.findUnique({
    where: { id: escrowId },
    include: { project: { select: { portfolioItem: { select: { id: true } } } } },
  });
  if (!escrow) throw new AdminControlError("Escrow not found.");
  const hasPortfolio = Boolean(escrow.project.portfolioItem);
  const decision = adminRefundDecision({ status: escrow.status, hasPortfolio });
  if (!decision.allow || decision.createPortfolio || decision.markTalentPaid || decision.callProvider) {
    throw new AdminControlError("A refund cannot create an outcome card, mark the talent paid, or contact the provider.");
  }
  const cardsBefore = await prisma.portfolioItem.count({ where: { projectId: escrow.projectId } });
  await prisma.$transaction(async (tx) => {
    const updated = await tx.projectEscrow.updateMany({
      where: { id: escrow.id, status: escrow.status },
      data: { status: decision.nextStatus },
    });
    if (updated.count !== 1) throw new AdminControlError("This escrow could not be recorded as refunded.");
    const cardsAfter = await tx.portfolioItem.count({ where: { projectId: escrow.projectId } });
    if (cardsAfter !== cardsBefore) throw new AdminControlError("A refund cannot create an outcome card.");
    await tx.auditLog.create({
      data: auditRow(actorId, "admin.escrow.refund", "ProjectEscrow", escrow.id, {
        amountMinor: escrow.amountMinor,
        currency: escrow.currency,
        createPortfolio: false,
        markTalentPaid: false,
        providerContacted: false,
      }),
    });
  });
  return decision.reason;
}

async function refundPaymentRecord(actorId: string, paymentId: string) {
  const payment = await prisma.payment.findUnique({ where: { id: paymentId } });
  if (!payment) throw new AdminControlError("Payment not found.");
  const decision = adminRefundDecision({ status: payment.status, hasPortfolio: false });
  if (!decision.allow || decision.createPortfolio || decision.markTalentPaid || decision.callProvider) {
    throw new AdminControlError("A refund cannot create an outcome card, mark the talent paid, or contact the provider.");
  }
  await prisma.$transaction(async (tx) => {
    const updated = await tx.payment.updateMany({
      where: { id: payment.id, status: payment.status, amountMinor: payment.amountMinor },
      data: { status: decision.nextStatus },
    });
    if (updated.count !== 1) throw new AdminControlError("This payment could not be recorded as refunded.");
    await tx.auditLog.create({
      data: auditRow(actorId, "admin.payment.refund", "Payment", payment.id, {
        amountMinor: payment.amountMinor,
        currency: payment.currency,
        createPortfolio: false,
        markTalentPaid: false,
        providerContacted: false,
      }),
    });
  });
  return decision.reason;
}

export async function refundMoneyRecord(actorId: string, kind: string, id: string) {
  if (kind === "escrow") return refundEscrowRecord(actorId, id);
  if (kind === "payment") return refundPaymentRecord(actorId, id);
  throw new AdminControlError("Choose a payment or an escrow record.");
}

export async function markMoneyResolved(actorId: string, kind: string, id: string) {
  if (kind === "payment") {
    const row = await prisma.payment.findUnique({ where: { id } });
    if (!row) throw new AdminControlError("Payment not found.");
    const decision = markResolvedDecision({ alreadyResolved: row.opsResolvedAt !== null });
    if (!decision.allow || decision.changesMoney) throw new AdminControlError(decision.reason);
    const updated = await prisma.payment.updateMany({
      where: { id: row.id, status: row.status, amountMinor: row.amountMinor, opsResolvedAt: null },
      data: { opsResolvedAt: new Date() },
    });
    if (updated.count !== 1) throw new AdminControlError("This issue could not be marked resolved.");
    await prisma.auditLog.create({
      data: auditRow(actorId, "admin.payment.resolved", "Payment", row.id, { changesMoney: false, status: row.status }),
    });
    return decision.reason;
  }
  if (kind === "escrow") {
    const row = await prisma.projectEscrow.findUnique({ where: { id } });
    if (!row) throw new AdminControlError("Escrow not found.");
    const decision = markResolvedDecision({ alreadyResolved: row.opsResolvedAt !== null });
    if (!decision.allow || decision.changesMoney) throw new AdminControlError(decision.reason);
    const updated = await prisma.projectEscrow.updateMany({
      where: { id: row.id, status: row.status, amountMinor: row.amountMinor, opsResolvedAt: null },
      data: { opsResolvedAt: new Date() },
    });
    if (updated.count !== 1) throw new AdminControlError("This issue could not be marked resolved.");
    await prisma.auditLog.create({
      data: auditRow(actorId, "admin.escrow.resolved", "ProjectEscrow", row.id, { changesMoney: false, status: row.status }),
    });
    return decision.reason;
  }
  throw new AdminControlError("Choose a payment or an escrow record.");
}

export async function resolveStoredDispute(actorId: string, disputeId: string, input: {
  resolution: DisputeResolutionKind;
  partialAmount?: unknown;
  partialCurrency?: unknown;
  alsoRelease?: boolean;
}) {
  const dispute = await prisma.dispute.findUnique({
    where: { id: disputeId },
    include: { project: { include: { escrow: true, portfolioItem: { select: { id: true } } } } },
  });
  if (!dispute || dispute.status !== "open") throw new AdminControlError("This dispute is not open.");
  const project = dispute.project;
  const escrow = project.escrow;
  const partial = input.resolution === "partial"
    ? parsePartialSettlement(input.partialAmount, input.partialCurrency)
    : null;
  const decision = resolveDisputeDecision({
    resolution: input.resolution,
    employerMarked: project.employerCompletedAt !== null,
    seekerMarked: project.seekerCompletedAt !== null,
    escrowStatus: escrow ? asEscrowStatus(escrow.status) : null,
    projectStatus: asProjectStatus(project.status),
    hasPortfolio: Boolean(project.portfolioItem),
    partialAmountMinor: partial?.partialAmountMinor ?? null,
    partialCurrency: partial?.partialCurrency ?? null,
    alsoRelease: Boolean(input.alsoRelease),
  });
  if (!decision.allow) throw new AdminControlError(decision.reason);
  if (decision.createPortfolio && !decision.releasePayment) {
    throw new AdminControlError("An outcome card is created only when escrow is released.");
  }
  if (decision.releasePayment) {
    if (!escrow) throw new AdminControlError("This project has no escrow to release.");
    await releaseEscrowByAdmin(actorId, escrow.id);
  }
  if (decision.refund) {
    if (!escrow) throw new AdminControlError("This project has no escrow to refund.");
    await refundEscrowRecord(actorId, escrow.id);
  }
  await prisma.dispute.updateMany({
    where: { id: dispute.id, status: "open" },
    data: {
      status: "resolved",
      resolution: input.resolution,
      partialAmountMinor: decision.storePartial ? partial?.partialAmountMinor ?? null : null,
      partialCurrency: decision.storePartial ? partial?.partialCurrency ?? null : null,
      alsoRelease: Boolean(decision.releasePayment && input.resolution === "partial"),
      resolvedById: actorId,
      resolvedAt: new Date(),
    },
  });
  await prisma.auditLog.create({
    data: auditRow(actorId, "admin.dispute.resolve", "Dispute", dispute.id, {
      resolution: input.resolution,
      partialAmountMinor: partial?.partialAmountMinor ?? null,
      partialCurrency: partial?.partialCurrency ?? null,
      createPortfolio: decision.createPortfolio,
      releasePayment: decision.releasePayment,
      changesMoney: decision.changesMoney,
    }),
  });
  return decision.reason;
}

export async function setReviewModerated(actorId: string, reviewId: string, moderated: boolean) {
  const review = await prisma.projectReview.findUnique({ where: { id: reviewId }, select: { id: true, moderated: true } });
  if (!review) throw new AdminControlError("Review not found.");
  if (review.moderated === moderated) {
    throw new AdminControlError(moderated ? "This review is already hidden from the public average." : "This review is already in the public average.");
  }
  await prisma.$transaction([
    prisma.projectReview.update({ where: { id: review.id }, data: { moderated } }),
    prisma.auditLog.create({
      data: auditRow(actorId, moderated ? "admin.review.hide" : "admin.review.restore", "ProjectReview", review.id, { moderated }),
    }),
  ]);
  return moderated
    ? "The review is hidden from the public average. It was not deleted."
    : "The review is back in the public average.";
}

export async function setCardRevoked(actorId: string, cardId: string, revoked: boolean) {
  const card = await prisma.portfolioItem.findUnique({ where: { id: cardId }, select: { id: true, verificationRevoked: true } });
  if (!card) throw new AdminControlError("Outcome card not found.");
  if (card.verificationRevoked === revoked) {
    throw new AdminControlError(revoked ? "Verification is already revoked." : "Verification is already public.");
  }
  await prisma.$transaction([
    prisma.portfolioItem.update({ where: { id: card.id }, data: { verificationRevoked: revoked } }),
    prisma.auditLog.create({
      data: auditRow(actorId, revoked ? "admin.portfolio.revoke" : "admin.portfolio.restore", "PortfolioItem", card.id, {
        verificationRevoked: revoked,
      }),
    }),
  ]);
  return revoked
    ? "Verification revoked. The card is no longer public and the skill graph no longer counts it."
    : "Verification restored. The card is public again and the skill graph counts it.";
}

export async function saveCardOutcome(actorId: string, cardId: string, raw: unknown) {
  const outcomeSummary = parseOutcomeEdit(raw);
  const card = await prisma.portfolioItem.findUnique({ where: { id: cardId }, select: { id: true } });
  if (!card) throw new AdminControlError("Outcome card not found.");
  await prisma.$transaction([
    prisma.portfolioItem.update({ where: { id: card.id }, data: { outcomeSummary } }),
    prisma.auditLog.create({
      data: auditRow(actorId, "admin.portfolio.outcome", "PortfolioItem", card.id, { outcomeSummary }),
    }),
  ]);
  return "The outcome summary was saved. Skills, payment, and verification were not changed.";
}

async function upsertFlag(key: string, payload: unknown, actorId: string, action: string, details: unknown) {
  const body = JSON.stringify(payload);
  await prisma.$transaction(async (tx) => {
    const flag = await tx.featureFlag.upsert({
      where: { key },
      update: { enabled: true, payload: body },
      create: { key, enabled: true, payload: body },
    });
    await tx.auditLog.create({
      data: auditRow(actorId, action, "FeatureFlag", flag.id, details),
    });
  });
}

export async function getCommissionBps() {
  const flag = await prisma.featureFlag.findUnique({ where: { key: COMMISSION_BPS_KEY } });
  if (!flag) return DEFAULT_COMMISSION_BPS;
  try {
    const payload = JSON.parse(flag.payload) as { basisPoints?: unknown };
    return parseCommissionBps(payload.basisPoints);
  } catch {
    return DEFAULT_COMMISSION_BPS;
  }
}

export async function saveCommissionBps(actorId: string, value: unknown) {
  const basisPoints = parseCommissionBps(value);
  await upsertFlag(COMMISSION_BPS_KEY, { basisPoints }, actorId, "admin.settings.commission", { basisPoints });
  return `Commission saved at ${basisPoints} basis points. No payment was moved.`;
}

export async function getPayoutCurrencies() {
  const flag = await prisma.featureFlag.findUnique({ where: { key: PAYOUT_CURRENCIES_KEY } });
  if (!flag) return [] as string[];
  try {
    const payload = JSON.parse(flag.payload) as { codes?: unknown };
    return parsePayoutCurrencies(payload.codes);
  } catch {
    return [] as string[];
  }
}

export async function savePayoutCurrencies(actorId: string, value: unknown) {
  const codes = parsePayoutCurrencies(value);
  await upsertFlag(PAYOUT_CURRENCIES_KEY, { codes }, actorId, "admin.settings.payout_currencies", { codes: codes.join(",") });
  return codes.length
    ? `Payout currencies saved: ${codes.join(", ")}. No exchange rates were stored.`
    : "Payout currency list cleared. No exchange rates were stored.";
}

export async function getNotificationTemplates(): Promise<NotificationTemplate[]> {
  const flag = await prisma.featureFlag.findUnique({ where: { key: NOTIFICATION_TEMPLATES_KEY } });
  if (!flag) return DEFAULT_NOTIFICATION_TEMPLATES.map((item) => ({ ...item }));
  try {
    const payload = JSON.parse(flag.payload) as { templates?: { key?: string; subject?: string; body?: string }[] };
    const byKey = new Map((payload.templates ?? []).map((item) => [item.key, item]));
    return NOTIFICATION_TEMPLATE_KEYS.map((key) => {
      const fallback = DEFAULT_NOTIFICATION_TEMPLATES.find((item) => item.key === key);
      const found = byKey.get(key);
      const subject = typeof found?.subject === "string" && found.subject.trim() ? found.subject.trim() : fallback?.subject ?? "";
      const body = typeof found?.body === "string" && found.body.trim() ? found.body.trim() : fallback?.body ?? "";
      return { key, label: fallback?.label ?? key, subject, body };
    });
  } catch {
    return DEFAULT_NOTIFICATION_TEMPLATES.map((item) => ({ ...item }));
  }
}

export async function saveNotificationTemplates(actorId: string, fields: Record<NotificationTemplateKey, { subject: unknown; body: unknown }>) {
  const templates = parseNotificationTemplates(fields);
  await upsertFlag(NOTIFICATION_TEMPLATES_KEY, { templates }, actorId, "admin.settings.notification_templates", {
    templates: templates.map((item) => item.key).join(","),
  });
  return smtpIsConfigured()
    ? "Templates saved. Email is sent only when a notice is dispatched, because SMTP is configured."
    : "Templates saved. They were not sent, because SMTP is not configured.";
}

export async function openProjectDispute(actor: { id: string; name: string }, slug: string, reasonRaw: unknown) {
  const reason = parseDisputeReason(reasonRaw);
  const project = await prisma.project.findUnique({
    where: { slug },
    select: { id: true, title: true, employerId: true, acceptedSeekerId: true, status: true },
  });
  if (!project) throw new AdminControlError("Project not found.");
  if (actor.id !== project.employerId && actor.id !== project.acceptedSeekerId) {
    throw new AdminControlError("Only the business or the talent on this project can open a dispute.");
  }
  if (!project.acceptedSeekerId || project.status === "open") {
    throw new AdminControlError("The workspace opens after a talent is accepted.");
  }
  const existing = await prisma.dispute.findFirst({
    where: { projectId: project.id, status: "open" },
    select: { id: true },
  });
  if (existing) throw new AdminControlError("A dispute is already open on this project.");
  const templates = await getNotificationTemplates();
  const template = templates.find((item) => item.key === "dispute_opened") ?? DEFAULT_NOTIFICATION_TEMPLATES[1];
  const dispute = await prisma.$transaction(async (tx) => {
    const again = await tx.dispute.findFirst({ where: { projectId: project.id, status: "open" }, select: { id: true } });
    if (again) throw new AdminControlError("A dispute is already open on this project.");
    const created = await tx.dispute.create({
      data: { projectId: project.id, openedById: actor.id, reason, status: "open" },
    });
    await tx.auditLog.create({
      data: auditRow(actor.id, "project.dispute.open", "Dispute", created.id, { projectId: project.id }),
    });
    return created;
  });
  const otherId = actor.id === project.employerId ? project.acceptedSeekerId : project.employerId;
  if (otherId) {
    const text = renderNotificationTemplate(template.body, { project: project.title, reason, name: actor.name });
    await notify(otherId, template.subject, text, smtpIsConfigured() ? "email" : "in-app", true).catch(() => undefined);
  }
  return dispute.id;
}

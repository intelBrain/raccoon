import { randomBytes } from "node:crypto";
import { Prisma } from "@prisma/client";
import { audit } from "./auth";
import { awardDecision } from "./award";
import { randomToken } from "./crypto";
import { prisma } from "./db";
import { getDirectConnectOffer } from "./direct-connect-fee";
import { readSubscriptionAccess } from "./subscription-store";
import { notify } from "./notify";
import { getPathwaySettings } from "./pathways-store";
import { slugify } from "./jobs";
import { parseJson } from "./json";
import { initializePaystack, paystackAmount, paystackCheckoutUrl, verifyPaystackTransaction } from "./payments/paystack";
import { projectDirectConnectQuote } from "@/lib/direct-connect-fee-policy";
import { paidConnectFor } from "@/lib/award";
import { openSuccessFee } from "@/lib/success-fee";
import { saveEscrowDestination } from "./escrow-accounts";
import { openRailFeeConnection } from "./connections";
import { destinationLabel, ESCROW_RAILS, escrowRailLabel, isEscrowRail, readEscrowMoney, type EscrowDestination } from "./escrow-rails";
import { FUNDS_FROZEN_MESSAGE, fundsAreFrozen } from "./funds-freeze";
import {
  asEscrowStatus,
  asProjectStatus,
  completionReason,
  DEFAULT_MILESTONE_TITLES,
  depositIsReleasable,
  holdProjectFunds,
  projectDepositMinor,
  parseMilestoneStatus,
  parseMilestoneTitle,
  parsePreferredPay,
  parseReviewComment,
  parseReviewScore,
  paystackIsConfigured,
  portfolioOutcome,
  postedPayRange,
  portfolioSummary,
  settleProject,
  type ParsedProjectInput,
  type ProjectStatus,
  type ProviderConfirmation,
} from "./project-loop";

function preferredPay(value: unknown, minMinor: number | null, maxMinor: number | null) {
  try {
    return parsePreferredPay(value, postedPayRange(minMinor, maxMinor));
  } catch (error) {
    throw new ProjectError(error instanceof Error ? error.message : "Enter a preferred pay inside the posted range.", 400);
  }
}

function agreedPay(quoteMinor: number | null, budgetMinor: number, minMinor: number | null, maxMinor: number | null) {
  const range = postedPayRange(minMinor, maxMinor);
  if (!range) return budgetMinor;
  if (quoteMinor == null || quoteMinor < range.minMinor || quoteMinor > range.maxMinor) {
    throw new ProjectError("This application has no preferred pay inside the posted range.", 409);
  }
  return quoteMinor;
}

export class ProjectError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

type Actor = { id: string; role: string; email: string; name: string; kycStatus: string };

export type PaymentStart = {
  configured: boolean;
  authorizationUrl: string | null;
  error?: string;
};

function appUrl() {
  return (process.env.APP_URL || "http://127.0.0.1:3000").replace(/\/$/, "");
}

async function safeNotify(userId: string, title: string, body: string) {
  try {
    await notify(userId, title, body);
  } catch (error) {
    console.error("Project notification failed", error instanceof Error ? error.message : "unknown");
  }
}

export function paystackCheckoutDestination(value: string) {
  if (!paystackCheckoutUrl(value)) {
    throw new ProjectError("The payment provider returned an unexpected checkout destination.", 502);
  }
  return new URL(value);
}

export async function createProjectPost(actor: Actor, input: ParsedProjectInput) {
  if (actor.role !== "employer") throw new ProjectError("Only employers can post a project.", 403);
  if (actor.kycStatus === "rejected") {
    throw new ProjectError("Your company check was rejected, so you cannot post a project.", 403);
  }
  let created = null;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const pathways = await getPathwaySettings();
      const teamSize = pathways.teamProjects ? input.teamSize : 1;
      created = await prisma.project.create({
        data: {
          employerId: actor.id,
          title: input.title,
          slug: slugify(input.title),
          deliverables: input.deliverables,
          skills: JSON.stringify(input.skills),
          timeline: input.timeline,
          responseHours: input.responseHours,
          budgetMinor: input.budgetMinor,
          currency: input.currency,
          deadlineAt: input.deadlineAt,
          status: "open",
          teamSize,
          paymentSplit: teamSize > 1 ? input.paymentSplit : "leader",
          experienceFit: input.experienceFit,
          showTeamNames: input.showTeamNames,
        },
      });
      break;
    } catch (error) {
      if (attempt === 1 || !(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002") throw error;
    }
  }
  if (!created) throw new ProjectError("The project could not be posted. Try again.", 500);
  await audit("project.create", "Project", created.id, actor.id, { currency: created.currency, amountMinor: created.budgetMinor });
  return created;
}

export async function applyToProject(actor: Actor, slug: string, quote?: unknown) {
  if (actor.role !== "seeker") throw new ProjectError("Only talent can apply to a project.", 403);
  const project = await prisma.project.findUnique({
    where: { slug },
    select: { id: true, status: true, title: true, employerId: true, budgetMinMinor: true, budgetMaxMinor: true },
  });
  if (!project) throw new ProjectError("Project not found.", 404);
  if (project.status !== "open") throw new ProjectError("This project is not open for applications.", 409);
  const quoteMinor = preferredPay(quote, project.budgetMinMinor, project.budgetMaxMinor);
  const existing = await prisma.projectApplication.findUnique({
    where: { projectId_seekerId: { projectId: project.id, seekerId: actor.id } },
  });
  if (existing?.status === "invited") {
    await prisma.projectApplication.update({ where: { id: existing.id }, data: { status: "applied", quoteMinor } });
    await audit("project.invite.accept", "Project", project.id, actor.id, { quoteMinor });
    await safeNotify(project.employerId, "Invitation accepted", `${actor.name} accepted the invitation for ${project.title}.`);
    return project;
  }
  if (existing) throw new ProjectError("You already applied to this project.", 409);
  const { paid, offer } = await projectApplicationGate(actor.id, project.id, "new");
  try {
    await prisma.projectApplication.create({ data: { projectId: project.id, seekerId: actor.id, status: "applied", quoteMinor } });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new ProjectError("You already applied to this project.", 409);
    }
    throw error;
  }
  await audit("project.apply", "Project", project.id, actor.id, { quoteMinor, directConnect: paid && offer.enabled });
  await safeNotify(
    project.employerId,
    paid && offer.enabled ? "Direct Connect application" : "New project application",
    paid && offer.enabled
      ? `${actor.name} applied to ${project.title} with Direct Connect, which raises their chance of being chosen.`
      : `${actor.name} applied to ${project.title}.`,
  );
  return project;
}

async function projectApplicationGate(seekerId: string, projectId: string, mode: "new" | "invite") {
  const [paid, offer, access] = await Promise.all([
    paidConnectFor(seekerId, { projectId }),
    getDirectConnectOffer(),
    readSubscriptionAccess(seekerId),
  ]);
  if (!access.programEnabled && !offer.enabled) return { paid, offer };
  if (!access.programEnabled) {
    if (!paid) throw new ProjectError("Pay Direct Connect before applying.", 402);
    return { paid, offer };
  }
  if (!offer.enabled) {
    if (mode === "new" && !access.allow) {
      throw new ProjectError(access.reason || "A subscription is required while Direct Connect is off.", 402);
    }
    return { paid, offer };
  }
  if (mode === "new" && !access.allow) throw new ProjectError(access.reason, 402);
  return { paid, offer };
}

export async function inviteProjectTalent(actor: Actor, slug: string, seekerId: string, note?: string) {
  if (actor.role !== "employer") throw new ProjectError("Only the business that posted this project can invite talent.", 403);
  if (!seekerId) throw new ProjectError("Choose talent to invite.", 400);
  const project = await prisma.project.findUnique({ where: { slug } });
  if (!project) throw new ProjectError("Project not found.", 404);
  if (project.employerId !== actor.id) throw new ProjectError("Only the business that posted this project can invite talent.", 403);
  if (project.status !== "open") throw new ProjectError("Invite talent while the project is still open.", 409);
  const seeker = await prisma.user.findUnique({ where: { id: seekerId }, select: { id: true, role: true, name: true } });
  if (!seeker || seeker.role !== "seeker") throw new ProjectError("Choose talent you have completed a project with.", 404);
  const past = await prisma.project.findFirst({
    where: {
      employerId: actor.id,
      acceptedSeekerId: seekerId,
      status: "completed",
      escrow: { status: "released" },
      portfolioItem: { isNot: null },
    },
    select: { id: true },
  });
  if (!past) {
    throw new ProjectError("You can invite talent only after a completed project with a released payment.", 409);
  }
  const existing = await prisma.projectApplication.findUnique({
    where: { projectId_seekerId: { projectId: project.id, seekerId } },
  });
  if (existing?.status === "invited") throw new ProjectError("You already invited this person.", 409);
  if (existing) throw new ProjectError("This person already applied.", 409);
  try {
    await prisma.projectApplication.create({
      data: { projectId: project.id, seekerId, status: "invited", invitedAt: new Date() },
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new ProjectError("This person already has an application on this project.", 409);
    }
    throw error;
  }
  await audit("project.invite", "Project", project.id, actor.id, { seekerId });
  const cleanNote = (note ?? "").trim().replace(/\s+/g, " ").slice(0, 280);
  await safeNotify(
    seekerId,
    "Project invitation",
    `${actor.name} invited you to ${project.title}. Accept the invitation, then the business accepts you and pays before the workspace opens.${cleanNote ? ` Note: ${cleanNote}` : ""}`,
  );
  return project;
}

export async function acceptProjectInvite(actor: Actor, slug: string, quote?: unknown) {
  if (actor.role !== "seeker") throw new ProjectError("Only the invited talent can accept this invitation.", 403);
  const project = await prisma.project.findUnique({ where: { slug }, select: { id: true, status: true, title: true, employerId: true, budgetMinMinor: true, budgetMaxMinor: true } });
  if (!project) throw new ProjectError("Project not found.", 404);
  if (project.status !== "open") throw new ProjectError("This invitation is no longer open.", 409);
  await projectApplicationGate(actor.id, project.id, "invite");
  const quoteMinor = preferredPay(quote, project.budgetMinMinor, project.budgetMaxMinor);
  const application = await prisma.projectApplication.findUnique({
    where: { projectId_seekerId: { projectId: project.id, seekerId: actor.id } },
  });
  if (!application || application.status !== "invited") throw new ProjectError("There is no invitation to accept.", 404);
  await prisma.projectApplication.update({ where: { id: application.id }, data: { status: "applied", quoteMinor } });
  await audit("project.invite.accept", "Project", project.id, actor.id, { quoteMinor });
  await safeNotify(project.employerId, "Invitation accepted", `${actor.name} accepted the invitation for ${project.title}. You can accept them, then pay, before the workspace opens.`);
  return project;
}

export async function recordProjectFeeRail(actor: Actor, slug: string, destination: EscrowDestination) {
  if (actor.role !== "seeker") throw new ProjectError("Only talent can pay Direct Connect for a project.", 403);
  const project = await prisma.project.findUnique({ where: { slug } });
  if (!project || project.status === "cancelled") throw new ProjectError("This project is not open for Direct Connect.", 404);
  const paid = await prisma.connection.findFirst({
    where: {
      seekerId: actor.id,
      projectId: project.id,
      paidAt: { not: null },
      status: { in: ["awaiting_confirmation", "awaiting_release", "held", "active", "hired"] },
    },
    select: { id: true },
  });
  if (paid) throw new ProjectError("This fee is already in progress.", 409);
  const offer = await getDirectConnectOffer();
  if (!offer.enabled) throw new ProjectError("Direct Connect is not offered.", 409);
  const quote = projectDirectConnectQuote(offer.baseFeeMinor, project.budgetMinor, project.currency);
  if (!quote) throw new ProjectError("This Direct Connect fee cannot be collected.", 400);
  await openRailFeeConnection({
    seekerId: actor.id,
    employerId: project.employerId,
    projectId: project.id,
    feeMinor: quote.totalMinor,
    currency: quote.currency,
    pricingJson: JSON.stringify(quote),
    destination,
    title: project.title,
  });
}

export async function recordProjectEscrowSend(actor: Actor, slug: string, destination: EscrowDestination) {
  const project = await prisma.project.findUnique({ where: { slug }, include: { escrow: true } });
  if (!project) throw new ProjectError("Project not found.", 404);
  if (actor.role !== "employer" || project.employerId !== actor.id) {
    throw new ProjectError("Only the business that posted this project can pay.", 403);
  }
  const payer = await prisma.user.findUnique({ where: { id: actor.id }, select: { attributes: true } });
  if (fundsAreFrozen(payer?.attributes)) throw new ProjectError(FUNDS_FROZEN_MESSAGE, 403);
  if (!project.escrow || !project.acceptedSeekerId) throw new ProjectError("Accept a talent before paying.", 409);
  if (project.status === "cancelled") throw new ProjectError("This project was cancelled. Pay was not released.", 409);
  if (project.status === "completed" || project.escrow.status === "released") {
    throw new ProjectError("This payment is already released.", 409);
  }
  if (project.escrow.status === "held") throw new ProjectError("This payment is already held.", 409);
  const metadata = parseJson<Record<string, unknown>>(project.escrow.metadataJson, {});
  metadata.send = destination;
  const updated = await prisma.projectEscrow.updateMany({
    where: { id: project.escrow.id, status: { in: ["awaiting_payment", "failed"] } },
    data: { provider: destination.rail, status: "awaiting_payment", metadataJson: JSON.stringify(metadata) },
  });
  if (updated.count !== 1) throw new ProjectError("This payment can no longer be started.", 409);
  await saveEscrowDestination(actor.id, "send", destination);
  await audit("project.payment.rail", "ProjectEscrow", project.escrow.id, actor.id, {
    rail: destination.rail,
    amountMinor: project.escrow.amountMinor,
    currency: project.escrow.currency,
  });
  await safeNotify(actor.id, "Escrow transfer recorded", `${project.title} is waiting for the platform to confirm your ${destinationLabel(destination)} transfer.`);
}

export async function confirmEscrowRailPayment(actorId: string, escrowId: string) {
  const escrow = await prisma.projectEscrow.findUnique({
    where: { id: escrowId },
    include: { project: { select: { id: true, title: true, status: true, acceptedSeekerId: true } } },
  });
  if (!escrow || !isEscrowRail(escrow.provider) || escrow.status !== "awaiting_payment") {
    throw new ProjectError("This transfer is not waiting for confirmation.", 409);
  }
  const updated = await prisma.projectEscrow.updateMany({
    where: { id: escrow.id, status: "awaiting_payment", provider: { in: [...ESCROW_RAILS] } },
    data: { status: "held", providerConfirmedAt: new Date() },
  });
  if (updated.count !== 1) throw new ProjectError("This transfer is not waiting for confirmation.", 409);
  if (escrow.project.status === "accepted") {
    await prisma.project.updateMany({ where: { id: escrow.project.id, status: "accepted" }, data: { status: "in_progress" } });
  }
  await ensureProjectMilestones(escrow.project.id).catch(() => undefined);
  const metadata = parseJson<{ send?: EscrowDestination }>(escrow.metadataJson, {});
  const via = metadata.send ? destinationLabel(metadata.send) : escrowRailLabel(escrow.provider) ?? escrow.provider;
  await safeNotify(escrow.employerId, "Escrow held", `${escrow.project.title} now holds the ${via} transfer until the work is delivered.`);
  if (escrow.project.acceptedSeekerId) {
    await safeNotify(escrow.project.acceptedSeekerId, "Escrow held", `${escrow.project.title} is funded. The payment stays held until the work is delivered, then it is sent to the account you chose.`);
  }
  await audit("project.payment.rail_confirmed", "ProjectEscrow", escrow.id, actorId, { provider: escrow.provider });
  return "Transfer confirmed. The project funds are held.";
}

export async function beginProjectPayment(actor: Actor, slug: string): Promise<PaymentStart> {
  const project = await prisma.project.findUnique({ where: { slug }, include: { escrow: true } });
  if (!project) throw new ProjectError("Project not found.", 404);
  if (actor.role !== "employer" || project.employerId !== actor.id) {
    throw new ProjectError("Only the business that posted this project can pay.", 403);
  }
  const payer = await prisma.user.findUnique({ where: { id: actor.id }, select: { attributes: true } });
  if (fundsAreFrozen(payer?.attributes)) throw new ProjectError(FUNDS_FROZEN_MESSAGE, 403);
  if (!project.escrow || !project.acceptedSeekerId) throw new ProjectError("Accept a talent before paying.", 409);
  if (project.status === "cancelled") throw new ProjectError("This project was cancelled. Pay was not released.", 409);
  if (project.status === "completed" || project.escrow.status === "released") {
    throw new ProjectError("This payment is already released.", 409);
  }
  if (project.escrow.status === "held") return { configured: true, authorizationUrl: null };
  const secret = process.env.PAYSTACK_SECRET_KEY;
  if (!paystackIsConfigured(secret)) return { configured: false, authorizationUrl: null };
  const charge = paystackAmount(project.escrow.amountMinor, project.currency);
  if (!charge) {
    throw new ProjectError("This budget cannot be collected by Direct Connect. Check the amount and the 3-letter currency.", 400);
  }
  let reference = project.escrow.providerRef ?? "";
  if (!reference || project.escrow.status === "failed") {
    reference = `prj_${randomBytes(16).toString("hex")}`;
    const reset = await prisma.projectEscrow.updateMany({
      where: { id: project.escrow.id, status: { in: ["awaiting_payment", "failed"] } },
      data: { providerRef: reference, status: "awaiting_payment" },
    });
    if (reset.count !== 1) throw new ProjectError("This payment can no longer be started.", 409);
  }
  let checkout: { authorizationUrl: string; reference: string };
  try {
    checkout = await initializePaystack({
      secret: secret ?? "",
      email: actor.email,
      amountMinor: charge.amountMinor,
      currency: charge.currency,
      reference,
      callbackUrl: `${appUrl()}/projects/${project.slug}/workspace`,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === "Direct Connect is not configured.") throw new ProjectError("Payment is not configured.", 503);
    throw new ProjectError("Direct Connect could not start the payment.", 502);
  }
  if (checkout.reference !== reference) {
    await prisma.projectEscrow.updateMany({
      where: { id: project.escrow.id, status: { in: ["awaiting_payment", "failed"] } },
      data: { providerRef: checkout.reference },
    });
  }
  await audit("project.payment.started", "ProjectEscrow", project.escrow.id, actor.id, {
    amountMinor: charge.amountMinor,
    currency: charge.currency,
  });
  return { configured: true, authorizationUrl: checkout.authorizationUrl };
}

async function beginDepositPayment(actor: Actor, slug: string): Promise<PaymentStart> {
  const project = await prisma.project.findUnique({ where: { slug }, include: { escrow: true } });
  if (!project?.escrow?.depositMinor) throw new ProjectError("This project has no 10% payment.", 409);
  if (actor.role !== "employer" || project.employerId !== actor.id) {
    throw new ProjectError("Only the business that posted this project can pay.", 403);
  }
  if (project.escrow.depositStatus === "held" || project.escrow.depositStatus === "released") {
    return { configured: true, authorizationUrl: null };
  }
  const secret = process.env.PAYSTACK_SECRET_KEY;
  if (!paystackIsConfigured(secret)) return { configured: false, authorizationUrl: null };
  const charge = paystackAmount(project.escrow.depositMinor, project.currency);
  if (!charge) throw new ProjectError("This 10% payment cannot be collected. Check the amount and the 3-letter currency.", 400);
  const reference = project.escrow.depositRef || `dep_${randomBytes(16).toString("hex")}`;
  if (!project.escrow.depositRef) {
    await prisma.projectEscrow.updateMany({
      where: { id: project.escrow.id, depositStatus: "awaiting_payment" },
      data: { depositRef: reference },
    });
  }
  const checkout = await initializePaystack({
    secret: secret ?? "",
    email: actor.email,
    amountMinor: charge.amountMinor,
    currency: charge.currency,
    reference,
    callbackUrl: `${appUrl()}/projects/${project.slug}/workspace`,
  });
  await audit("project.deposit.started", "ProjectEscrow", project.escrow.id, actor.id, {
    amountMinor: charge.amountMinor,
    currency: charge.currency,
  });
  return { configured: true, authorizationUrl: checkout.authorizationUrl };
}

export async function acceptProjectApplicant(actor: Actor, slug: string, seekerId: string, payDeposit = false) {
  if (actor.role !== "employer") throw new ProjectError("Only the business that posted this project can accept an applicant.", 403);
  if (!seekerId) throw new ProjectError("Choose an applicant to accept.", 400);
  const project = await prisma.project.findUnique({ where: { slug } });
  if (!project) throw new ProjectError("Project not found.", 404);
  if (project.employerId !== actor.id) {
    throw new ProjectError("Only the business that posted this project can accept an applicant.", 403);
  }
  if (project.status !== "open" || project.acceptedSeekerId) {
    throw new ProjectError("This project already has an accepted talent.", 409);
  }
  const application = await prisma.projectApplication.findUnique({
    where: { projectId_seekerId: { projectId: project.id, seekerId } },
  });
  if (!application) throw new ProjectError("That person has not applied to this project.", 404);
  const quoteMinor = agreedPay(application.quoteMinor, project.budgetMinor, project.budgetMinMinor, project.budgetMaxMinor);
  const depositMinor = payDeposit ? projectDepositMinor(quoteMinor) : 0;
  const remainingMinor = quoteMinor - depositMinor;
  if (application.status === "invited") {
    throw new ProjectError("This person has not accepted the invitation yet. You still accept them and pay before the workspace opens.", 409);
  }
  const decision = await awardDecision(seekerId, { projectId: project.id });
  if (!decision.allowed) {
    throw new ProjectError(decision.message ?? "This person cannot be awarded yet.", 409);
  }
  await prisma.$transaction(async (transaction) => {
    const updated = await transaction.project.updateMany({
      where: { id: project.id, status: "open", acceptedSeekerId: null },
      data: { status: "accepted", acceptedSeekerId: seekerId },
    });
    if (updated.count !== 1) throw new ProjectError("This project already has an accepted talent.", 409);
    if (project.teamSize > 1) {
      await transaction.projectTeamMember.upsert({
        where: { projectId_userId: { projectId: project.id, userId: seekerId } },
        create: { projectId: project.id, userId: seekerId, role: "leader", status: "active" },
        update: { role: "leader", status: "active" },
      });
    }
    await transaction.projectEscrow.create({
      data: {
        projectId: project.id,
        employerId: actor.id,
        provider: "paystack",
        status: "awaiting_payment",
        amountMinor: remainingMinor,
        currency: project.currency,
        depositMinor: depositMinor || null,
        depositStatus: depositMinor ? "awaiting_payment" : null,
        providerRef: `prj_${randomBytes(16).toString("hex")}`,
        idempotencyKey: `project-escrow-${project.id}`,
      },
    });
  });
  await audit("project.accept", "Project", project.id, actor.id, { seekerId, depositMinor });
  await ensureProjectMilestones(project.id).catch(() => undefined);
  await safeNotify(seekerId, "Project accepted", `${actor.name} accepted you for ${project.title}. The workspace is open. The agreed wage is paid when the work is done.`);
  if (!depositMinor) return { slug: project.slug, payment: { configured: true, authorizationUrl: null } };
  try {
    const payment = await beginDepositPayment(actor, project.slug);
    return { slug: project.slug, payment };
  } catch (error) {
    const message = error instanceof ProjectError ? error.message : "The 10% payment could not start.";
    return {
      slug: project.slug,
      payment: { configured: paystackIsConfigured(process.env.PAYSTACK_SECRET_KEY), authorizationUrl: null, error: message },
    };
  }
}

async function persistHold(escrowId: string, projectId: string, nextStatus: ProjectStatus) {
  await prisma.$transaction(async (transaction) => {
    await transaction.projectEscrow.updateMany({
      where: { id: escrowId, status: { in: ["awaiting_payment", "failed"] } },
      data: { status: "held", providerConfirmedAt: new Date() },
    });
    if (nextStatus === "in_progress") {
      await transaction.project.updateMany({
        where: { id: projectId, status: "accepted" },
        data: { status: "in_progress" },
      });
    }
  });
  if (nextStatus === "in_progress") {
    await ensureProjectMilestones(projectId).catch((error) => {
      console.error("Project milestones were not added", error instanceof Error ? error.message : "unknown");
    });
  }
}

export async function creditTeamOutcome(
  transaction: Prisma.TransactionClient,
  projectId: string,
  portfolioItemId: string,
  leadId: string,
) {
  const members = await transaction.projectTeamMember.findMany({
    where: { projectId, status: "active", userId: { not: leadId } },
    include: { user: { select: { name: true } } },
  });
  const showing = await transaction.project.findUnique({ where: { id: projectId }, select: { showTeamNames: true } });
  const teamLabel = members.length === 0
    ? ""
    : showing?.showTeamNames === false
      ? "Team project"
      : `With ${members.map((member) => member.user.name).join(", ")}`;
  await transaction.portfolioItem.update({ where: { id: portfolioItemId }, data: { teamLabel } });
  await transaction.teamOutcomeCredit.deleteMany({ where: { portfolioItemId } });
  if (members.length > 0) {
    await transaction.teamOutcomeCredit.createMany({
      data: members.map((member) => ({ portfolioItemId, seekerId: member.userId })),
    });
  }
}

export async function notifyProjectReleased(projectId: string, leadId: string | null, employerId: string, title: string) {
  const seeker = leadId ? await prisma.user.findUnique({ where: { id: leadId }, select: { attributes: true } }) : null;
  const receive = readEscrowMoney(seeker?.attributes).receive;
  const talentPayout = receive
    ? ` It will be sent to ${destinationLabel(receive)}.`
    : " Choose Skrill, PayPal, M-Pesa, or a bank account so the payout has a destination.";
  const businessPayout = receive
    ? ` It will be sent to the talent by ${escrowRailLabel(receive.rail)}.`
    : " The talent has not chosen where to receive it yet.";
  if (leadId) {
    await safeNotify(leadId, "Project payment released", `${title} is complete and the held payment is released.${talentPayout}`);
    await safeNotify(employerId, "Project payment released", `${title} is complete and the held payment is released.${businessPayout}`);
  }
  const members = await prisma.projectTeamMember.findMany({
    where: { projectId, status: "active", ...(leadId ? { userId: { not: leadId } } : {}) },
    select: { userId: true },
  });
  for (const member of members) {
    await safeNotify(member.userId, "Project complete", `${title} is complete. The held payment was released to the project lead.`);
  }
}

async function persistRelease(project: {
  id: string;
  employerId: string;
  acceptedSeekerId: string | null;
  title: string;
  skills: string;
  deliverables: string;
  employerOutcomeNote?: string | null;
  seekerOutcomeNote?: string | null;
  escrow: { id: string; amountMinor: number; currency: string; providerRef: string | null };
}) {
  const seekerId = project.acceptedSeekerId;
  const providerRef = project.escrow.providerRef;
  if (!seekerId || !providerRef) throw new ProjectError("Payment could not be released.", 409);
  const now = new Date();
  await prisma.$transaction(async (transaction) => {
    const escrowUpdated = await transaction.projectEscrow.updateMany({
      where: {
        id: project.escrow.id,
        status: { in: ["awaiting_payment", "held"] },
        amountMinor: project.escrow.amountMinor,
        currency: project.escrow.currency,
        providerRef,
      },
      data: { status: "released", releasedAt: now, providerConfirmedAt: now, releaseSource: "paystack" },
    });
    if (escrowUpdated.count !== 1) {
      throw new ProjectError("Payment could not be released because the Direct Connect confirmation did not match the held charge.", 409);
    }
    const projectUpdated = await transaction.project.updateMany({
      where: {
        id: project.id,
        status: { in: ["accepted", "in_progress"] },
        acceptedSeekerId: seekerId,
        employerCompletedAt: { not: null },
        seekerCompletedAt: { not: null },
      },
      data: { status: "completed", completedAt: now },
    });
    if (projectUpdated.count !== 1) throw new ProjectError("The project could not be completed.", 409);
    const card = {
      seekerId,
      title: project.title,
      skills: project.skills,
      deliverablesSummary: portfolioSummary(project.deliverables),
      outcomeSummary: portfolioOutcome(project.deliverables, [project.employerOutcomeNote, project.seekerOutcomeNote]),
      completedAt: now,
    };
    const savedCard = await transaction.portfolioItem.upsert({
      where: { projectId: project.id },
      create: { ...card, projectId: project.id },
      update: card,
    });
    await creditTeamOutcome(transaction, project.id, savedCard.id, seekerId);
    await transaction.auditLog.create({
      data: {
        action: "project.payment.released",
        entity: "ProjectEscrow",
        entityId: project.escrow.id,
        userId: project.employerId,
        metadata: JSON.stringify({ amountMinor: project.escrow.amountMinor, currency: project.escrow.currency }),
      },
    });
  });
}

async function confirmedCharge(reference: string | null): Promise<ProviderConfirmation | null> {
  const secret = process.env.PAYSTACK_SECRET_KEY;
  if (!paystackIsConfigured(secret) || !reference) return null;
  const verified = await verifyPaystackTransaction(secret ?? "", reference).catch(() => null);
  if (!verified) return null;
  return { status: "success", amountMinor: verified.amountMinor, currency: verified.currency, reference: verified.reference };
}

export async function settleStoredProject(projectId: string) {
  const project = await prisma.project.findUnique({ where: { id: projectId }, include: { escrow: true } });
  const escrow = project?.escrow;
  if (!project || !escrow) throw new ProjectError("This project has no payment record.", 409);
  const configured = paystackIsConfigured(process.env.PAYSTACK_SECRET_KEY);
  const providerResult = await confirmedCharge(escrow.providerRef);
  const decision = settleProject({
    projectStatus: asProjectStatus(project.status),
    escrowStatus: asEscrowStatus(escrow.status),
    employerMarked: project.employerCompletedAt !== null,
    seekerMarked: project.seekerCompletedAt !== null,
    expectedAmountMinor: escrow.amountMinor,
    expectedCurrency: escrow.currency,
    expectedReference: escrow.providerRef ?? "",
    providerResult,
  });
  if (decision.escrowStatus === "failed" && escrow.status !== "failed" && escrow.status !== "released") {
    await prisma.projectEscrow.updateMany({
      where: { id: escrow.id, status: { in: ["awaiting_payment", "held"] }, providerRef: escrow.providerRef },
      data: { status: "failed" },
    });
  }
  if (!decision.releasePayment) return { released: false, reason: completionReason(decision, configured) };
  try {
    await persistRelease({ ...project, escrow });
  } catch (error) {
    const current = await prisma.project.findUnique({
      where: { id: project.id },
      include: { escrow: true, portfolioItem: true },
    });
    if (current?.status === "completed" && current.escrow?.status === "released" && current.portfolioItem) {
      if (current.acceptedSeekerId && current.escrow) {
        await openSuccessFee({
          seekerId: current.acceptedSeekerId,
          employerId: current.employerId,
          targetKind: "project",
          targetId: current.id,
          label: current.title,
          paidMinor: current.escrow.amountMinor,
          currency: current.escrow.currency,
        });
      }
      return { released: true, reason: "This project is already completed and payment is released." };
    }
    if (error instanceof ProjectError) throw error;
    throw new ProjectError("Payment could not be released.", 409);
  }
  await notifyProjectReleased(project.id, project.acceptedSeekerId, project.employerId, project.title);
  if (project.acceptedSeekerId) {
    await openSuccessFee({
      seekerId: project.acceptedSeekerId,
      employerId: project.employerId,
      targetKind: "project",
      targetId: project.id,
      label: project.title,
      paidMinor: escrow.amountMinor,
      currency: escrow.currency,
    });
  }
  return { released: true, reason: decision.reason };
}

export async function syncProjectHold(projectId: string) {
  const project = await prisma.project.findUnique({ where: { id: projectId }, include: { escrow: true } });
  if (!project?.escrow || project.escrow.status === "released" || project.status === "completed") return;
  if (isEscrowRail(project.escrow.provider)) {
    if (project.employerCompletedAt && project.seekerCompletedAt) await settleStoredProject(project.id);
    return;
  }
  const secret = process.env.PAYSTACK_SECRET_KEY;
  if (!paystackIsConfigured(secret) || !project.escrow.providerRef) return;
  if (!(project.escrow.status === "held" && project.status === "in_progress")) {
    const verified = await verifyPaystackTransaction(secret ?? "", project.escrow.providerRef).catch(() => null);
    const providerResult = verified
      ? { status: "success" as const, amountMinor: verified.amountMinor, currency: verified.currency, reference: verified.reference }
      : null;
    const decision = holdProjectFunds({
      projectStatus: asProjectStatus(project.status),
      escrowStatus: asEscrowStatus(project.escrow.status),
      expectedAmountMinor: project.escrow.amountMinor,
      expectedCurrency: project.escrow.currency,
      expectedReference: project.escrow.providerRef,
      providerResult,
    });
    if (decision.held) await persistHold(project.escrow.id, project.id, decision.projectStatus);
  }
  if (project.employerCompletedAt && project.seekerCompletedAt) await settleStoredProject(project.id);
}

export async function markProjectComplete(actor: Actor, slug: string, outcome?: { provided: boolean; note: string | null }) {
  const project = await prisma.project.findUnique({ where: { slug }, include: { escrow: true } });
  if (!project) throw new ProjectError("Project not found.", 404);
  const isEmployer = actor.role === "employer" && project.employerId === actor.id;
  const isSeeker = actor.role === "seeker" && project.acceptedSeekerId === actor.id;
  if (!isEmployer && !isSeeker) throw new ProjectError("You are not part of this project.", 403);
  if (project.status === "cancelled") {
    throw new ProjectError("This project was cancelled. Pay was not released and no portfolio item was added.", 409);
  }
  if (project.status === "completed") {
    const released = project.escrow?.status === "released";
    return {
      released,
      reason: released
        ? "This project is already completed and payment is released."
        : "This project is not paid. Payment was not released.",
    };
  }
  if (project.status === "open" || !project.acceptedSeekerId || !project.escrow) {
    throw new ProjectError("Accept a talent before marking this project complete.", 409);
  }
  const noteUpdate = outcome?.provided ? outcome.note : undefined;
  if (isEmployer) {
    const data = {
      ...(project.employerCompletedAt ? {} : { employerCompletedAt: new Date() }),
      ...(noteUpdate !== undefined ? { employerOutcomeNote: noteUpdate } : {}),
    };
    if (Object.keys(data).length > 0) {
      await prisma.project.updateMany({
        where: { id: project.id, status: { in: ["accepted", "in_progress"] } },
        data,
      });
    }
  } else {
    const data = {
      ...(project.seekerCompletedAt ? {} : { seekerCompletedAt: new Date() }),
      ...(noteUpdate !== undefined ? { seekerOutcomeNote: noteUpdate } : {}),
    };
    if (Object.keys(data).length > 0) {
      await prisma.project.updateMany({
        where: { id: project.id, status: { in: ["accepted", "in_progress"] } },
        data,
      });
    }
  }
  await audit("project.complete.mark", "Project", project.id, actor.id);
  return settleStoredProject(project.id);
}

export async function cancelProject(actor: Actor, slug: string) {
  if (actor.role !== "employer") throw new ProjectError("Only the business can cancel this project.", 403);
  const project = await prisma.project.findUnique({ where: { slug }, include: { escrow: true, portfolioItem: true } });
  if (!project) throw new ProjectError("Project not found.", 404);
  if (project.employerId !== actor.id) throw new ProjectError("Only the business can cancel this project.", 403);
  if (project.status === "completed" || project.portfolioItem || project.escrow?.status === "released") {
    throw new ProjectError("A completed project cannot be cancelled.", 409);
  }
  if (project.status === "cancelled") return;
  const updated = await prisma.project.updateMany({
    where: { id: project.id, status: { in: ["open", "accepted", "in_progress"] } },
    data: { status: "cancelled", cancelledAt: new Date() },
  });
  if (updated.count !== 1) throw new ProjectError("This project could not be cancelled.", 409);
  await audit("project.cancel", "Project", project.id, actor.id);
  const members = await prisma.projectTeamMember.findMany({
    where: { projectId: project.id, status: { in: ["active", "invited"] } },
    select: { userId: true },
  });
  const people = new Set(members.map((member) => member.userId));
  if (project.acceptedSeekerId) people.add(project.acceptedSeekerId);
  for (const userId of people) {
    await safeNotify(userId, "Project cancelled", `${project.title} was cancelled. Pay was not released.`);
  }
}

export async function activeTeamMember(projectId: string, userId: string) {
  const member = await prisma.projectTeamMember.findUnique({
    where: { projectId_userId: { projectId, userId } },
    select: { status: true },
  });
  return member?.status === "active";
}

async function partyProject(actor: Actor, slug: string) {
  const project = await prisma.project.findUnique({ where: { slug } });
  if (!project) throw new ProjectError("Project not found.", 404);
  if (project.employerId === actor.id || project.acceptedSeekerId === actor.id) return project;
  if (await activeTeamMember(project.id, actor.id)) return project;
  throw new ProjectError("You are not part of this project.", 403);
}

export async function addProjectMessage(actor: Actor, slug: string, body: string) {
  const project = await partyProject(actor, slug);
  if (project.status === "cancelled") throw new ProjectError("This project was cancelled.", 409);
  if (project.status === "completed") throw new ProjectError("This project is complete. The workspace is closed for new messages.", 409);
  if (project.status !== "accepted" && project.status !== "in_progress") {
    throw new ProjectError("The workspace opens after a talent is accepted.", 409);
  }
  const message = await prisma.projectMessage.create({ data: { projectId: project.id, authorId: actor.id, body } });
  await audit("project.message", "ProjectMessage", message.id, actor.id, { projectId: project.id });
  const teammates = await prisma.projectTeamMember.findMany({
    where: { projectId: project.id, status: "active" },
    select: { userId: true },
  });
  const recipients = new Set<string>();
  if (project.employerId !== actor.id) recipients.add(project.employerId);
  if (project.acceptedSeekerId && project.acceptedSeekerId !== actor.id) recipients.add(project.acceptedSeekerId);
  for (const member of teammates) {
    if (member.userId !== actor.id) recipients.add(member.userId);
  }
  for (const userId of recipients) {
    await safeNotify(userId, "New project message", `${actor.name} sent a message on ${project.title}.`);
  }
  return message;
}

export async function addProjectFileRecord(
  actor: Actor,
  slug: string,
  file: { filename: string; storagePath: string; mimeType: string; sizeBytes: number },
) {
  const project = await partyProject(actor, slug);
  if (project.status === "completed") throw new ProjectError("This project is complete. Files can no longer be uploaded.", 409);
  if (project.status === "cancelled") throw new ProjectError("This project was cancelled.", 409);
  if (project.status !== "accepted" && project.status !== "in_progress") {
    throw new ProjectError("The workspace opens after a talent is accepted.", 409);
  }
  const saved = await prisma.projectFile.create({
    data: { projectId: project.id, uploadedById: actor.id, ...file },
  });
  await audit("project.file", "ProjectFile", saved.id, actor.id, { sizeBytes: file.sizeBytes });
  return saved;
}

export async function projectFileForParty(slug: string, fileId: string, userId: string) {
  const file = await prisma.projectFile.findFirst({
    where: { id: fileId, project: { slug } },
    include: { project: { select: { id: true, employerId: true, acceptedSeekerId: true } } },
  });
  if (!file) throw new ProjectError("File not found.", 404);
  const allowed = file.project.employerId === userId || file.project.acceptedSeekerId === userId || await activeTeamMember(file.project.id, userId);
  if (!allowed) {
    throw new ProjectError("File not found.", 404);
  }
  return file;
}

export async function ensureProjectMilestones(projectId: string) {
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: { employerId: true, status: true },
  });
  if (!project || (project.status !== "accepted" && project.status !== "in_progress" && project.status !== "completed")) return;
  const existing = await prisma.projectMilestone.count({ where: { projectId } });
  if (existing > 0) return;
  await prisma.$transaction(async (transaction) => {
    const again = await transaction.projectMilestone.count({ where: { projectId } });
    if (again > 0) return;
    for (const [position, title] of DEFAULT_MILESTONE_TITLES.entries()) {
      const milestone = await transaction.projectMilestone.create({
        data: { projectId, title, position, status: "pending" },
      });
      await transaction.projectMilestoneUpdate.create({
        data: { milestoneId: milestone.id, actorId: project.employerId, title, status: "pending" },
      });
    }
  });
}

export async function updateProjectMilestone(actor: Actor, slug: string, milestoneId: string, title: unknown, status: unknown) {
  if (actor.role !== "employer") throw new ProjectError("Only the business can edit milestones.", 403);
  const project = await prisma.project.findUnique({ where: { slug }, select: { id: true, employerId: true, status: true } });
  if (!project || project.employerId !== actor.id) throw new ProjectError("Only the business can edit milestones.", 403);
  if (project.status === "cancelled") throw new ProjectError("This project was cancelled.", 409);
  const milestone = await prisma.projectMilestone.findFirst({ where: { id: milestoneId, projectId: project.id } });
  if (!milestone) throw new ProjectError("Milestone not found.", 404);
  const cleanTitle = parseMilestoneTitle(title);
  const cleanStatus = parseMilestoneStatus(status);
  await prisma.$transaction([
    prisma.projectMilestone.update({ where: { id: milestone.id }, data: { title: cleanTitle, status: cleanStatus } }),
    prisma.projectMilestoneUpdate.create({
      data: { milestoneId: milestone.id, actorId: actor.id, title: cleanTitle, status: cleanStatus },
    }),
  ]);
  await releaseDepositIfDue(project.id, actor.id);
}

async function releaseDepositIfDue(projectId: string, actorId: string) {
  const [milestones, escrow, project] = await Promise.all([
    prisma.projectMilestone.findMany({ where: { projectId }, select: { status: true } }),
    prisma.projectEscrow.findUnique({ where: { projectId } }),
    prisma.project.findUnique({ where: { id: projectId }, select: { title: true, acceptedSeekerId: true, employerId: true } }),
  ]);
  if (!escrow || escrow.depositStatus !== "held" || !escrow.depositMinor || !project) return;
  const done = milestones.filter((item) => item.status === "done").length;
  if (!depositIsReleasable(done, milestones.length)) return;
  const released = await prisma.projectEscrow.updateMany({
    where: { id: escrow.id, depositStatus: "held" },
    data: { depositStatus: "released" },
  });
  if (released.count !== 1) return;
  await audit("project.deposit.released", "ProjectEscrow", escrow.id, actorId, {
    amountMinor: escrow.depositMinor,
    currency: escrow.currency,
  });
  if (project.acceptedSeekerId) {
    await safeNotify(project.acceptedSeekerId, "Milestone payment released", `10% of ${project.title} is released because the project is at least 30% complete.`);
  }
  await safeNotify(project.employerId, "Milestone payment released", `10% of ${project.title} is released because the project is at least 30% complete.`);
}

export async function submitProjectReview(
  actor: Actor,
  slug: string,
  input: { outcomeQuality: unknown; communication: unknown; reliability: unknown; comment: unknown },
) {
  const project = await prisma.project.findUnique({ where: { slug }, include: { escrow: true } });
  if (!project) throw new ProjectError("Project not found.", 404);
  if (project.status !== "completed" || project.escrow?.status !== "released") {
    throw new ProjectError("Reviews open after the project is complete and payment is released.", 409);
  }
  const isEmployer = actor.role === "employer" && project.employerId === actor.id;
  const isSeeker = actor.role === "seeker" && project.acceptedSeekerId === actor.id;
  if (!isEmployer && !isSeeker) throw new ProjectError("You are not part of this project.", 403);
  const subjectId = isEmployer ? project.acceptedSeekerId : project.employerId;
  if (!subjectId) throw new ProjectError("This project has no one to review.", 409);
  const existing = await prisma.projectReview.findUnique({
    where: { projectId_authorId: { projectId: project.id, authorId: actor.id } },
    select: { id: true },
  });
  if (existing) throw new ProjectError("You already reviewed this project.", 409);
  await prisma.projectReview.create({
    data: {
      projectId: project.id,
      authorId: actor.id,
      subjectId,
      authorRole: isEmployer ? "employer" : "seeker",
      outcomeQuality: parseReviewScore(input.outcomeQuality, "Outcome quality"),
      communication: parseReviewScore(input.communication, "Communication"),
      reliability: parseReviewScore(input.reliability, "Reliability"),
      comment: parseReviewComment(input.comment),
    },
  });
}

export async function beginProjectDirectConnect(actor: Actor, slug: string): Promise<PaymentStart> {
  if (actor.role !== "seeker") throw new ProjectError("Only talent can pay Direct Connect for a project.", 403);
  const project = await prisma.project.findUnique({ where: { slug } });
  if (!project || project.status === "cancelled") throw new ProjectError("This project is not open for Direct Connect.", 404);
  const offer = await getDirectConnectOffer();
  if (!offer.enabled) throw new ProjectError("Direct Connect is not offered.", 409);
  const paid = await prisma.connection.findFirst({
    where: {
      seekerId: actor.id,
      projectId: project.id,
      paidAt: { not: null },
      status: { in: ["held", "active", "hired"] },
    },
    select: { id: true },
  });
  if (paid) return { configured: true, authorizationUrl: null };
  const waiting = await prisma.connection.findFirst({
    where: {
      seekerId: actor.id,
      projectId: project.id,
      status: { in: ["awaiting_confirmation", "awaiting_release"] },
    },
    select: { status: true },
  });
  if (waiting?.status === "awaiting_confirmation") throw new ProjectError("The platform still has to confirm this fee.", 409);
  if (waiting?.status === "awaiting_release") throw new ProjectError("Release this fee to the platform account before paying again.", 409);
  const secret = process.env.PAYSTACK_SECRET_KEY;
  if (!paystackIsConfigured(secret)) return { configured: false, authorizationUrl: null };
  const pending = await prisma.connection.findFirst({
    where: { seekerId: actor.id, projectId: project.id, status: "pending_payment" },
    include: { payment: true },
    orderBy: { createdAt: "desc" },
  });
  if (pending?.payment?.provider === "paystack" && pending.payment.status === "pending") {
    const metadata = parseJson<{ authorizationUrl?: string }>(pending.payment.metadataJson, {});
    if (metadata.authorizationUrl && paystackCheckoutUrl(metadata.authorizationUrl)) {
      return { configured: true, authorizationUrl: metadata.authorizationUrl };
    }
  }
  const seeker = await prisma.user.findUnique({ where: { id: actor.id }, select: { currency: true, email: true } });
  const quote = projectDirectConnectQuote(offer.baseFeeMinor, project.budgetMinor, project.currency);
  const charge = quote ? paystackAmount(quote.totalMinor, quote.currency) : null;
  if (!quote || !charge) throw new ProjectError("This Direct Connect fee cannot be collected.", 400);
  const connection = await prisma.connection.create({
    data: {
      seekerId: actor.id,
      employerId: project.employerId,
      projectId: project.id,
      status: "pending_payment",
      feeMinor: charge.amountMinor,
      currency: charge.currency,
      pricingJson: JSON.stringify(quote),
    },
  });
  const callbackUrl = `${appUrl()}/projects/${project.slug}`;
  try {
    const checkout = await initializePaystack({
      secret: secret ?? "",
      email: seeker?.email || actor.email,
      amountMinor: charge.amountMinor,
      currency: charge.currency,
      reference: `pdc_${randomToken(12)}`,
      callbackUrl,
    });
    await prisma.payment.create({
      data: {
        userId: actor.id,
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
    return { configured: true, authorizationUrl: checkout.authorizationUrl };
  } catch (error) {
    await prisma.connection.delete({ where: { id: connection.id } }).catch(() => undefined);
    const message = error instanceof Error ? error.message : "";
    if (message === "Direct Connect is not configured.") return { configured: false, authorizationUrl: null };
    throw new ProjectError("Direct Connect could not start.", 502);
  }
}

export async function applyProjectPaystackEvent(event: ProviderConfirmation) {
  const escrowDelegate = (prisma as { projectEscrow?: { findFirst?: unknown } }).projectEscrow;
  if (typeof escrowDelegate?.findFirst !== "function") return "ignored" as const;
  const deposit = await prisma.projectEscrow.findFirst({ where: { depositRef: event.reference } });
  if (deposit) {
    if (event.status === "success" && event.amountMinor === deposit.depositMinor && event.currency === deposit.currency && deposit.depositStatus === "awaiting_payment") {
      await prisma.projectEscrow.updateMany({
        where: { id: deposit.id, depositStatus: "awaiting_payment", depositRef: event.reference },
        data: { depositStatus: "held" },
      });
      return "held" as const;
    }
    if (event.status !== "success" && deposit.depositStatus === "awaiting_payment") {
      await prisma.projectEscrow.updateMany({
        where: { id: deposit.id, depositStatus: "awaiting_payment", depositRef: event.reference },
        data: { depositStatus: "failed" },
      });
      return "failed" as const;
    }
    return deposit.depositStatus === "released" ? "released" as const : "unconfirmed" as const;
  }
  const escrow = await prisma.projectEscrow.findFirst({
    where: { provider: "paystack", providerRef: event.reference },
    include: { project: true },
  });
  if (!escrow) return "ignored" as const;
  const held = holdProjectFunds({
    projectStatus: asProjectStatus(escrow.project.status),
    escrowStatus: asEscrowStatus(escrow.status),
    expectedAmountMinor: escrow.amountMinor,
    expectedCurrency: escrow.currency,
    expectedReference: escrow.providerRef ?? "",
    providerResult: event,
  });
  if (held.held) {
    await persistHold(escrow.id, escrow.projectId, held.projectStatus);
  } else if (held.escrowStatus === "failed" && escrow.status !== "released" && escrow.status !== "failed") {
    await prisma.projectEscrow.updateMany({
      where: { id: escrow.id, status: { in: ["awaiting_payment", "held"] }, providerRef: event.reference },
      data: { status: "failed" },
    });
    return "failed" as const;
  }
  if (event.status !== "success") return "unconfirmed" as const;
  const fresh = await prisma.project.findUnique({ where: { id: escrow.projectId }, include: { escrow: true } });
  const freshEscrow = fresh?.escrow;
  if (!fresh || !freshEscrow) return "unconfirmed" as const;
  if (freshEscrow.status === "released") return "released" as const;
  if (!fresh.employerCompletedAt || !fresh.seekerCompletedAt) {
    return freshEscrow.status === "held" ? "held" as const : "unconfirmed" as const;
  }
  const decision = settleProject({
    projectStatus: asProjectStatus(fresh.status),
    escrowStatus: asEscrowStatus(freshEscrow.status),
    employerMarked: true,
    seekerMarked: true,
    expectedAmountMinor: freshEscrow.amountMinor,
    expectedCurrency: freshEscrow.currency,
    expectedReference: freshEscrow.providerRef ?? "",
    providerResult: event,
  });
  if (!decision.releasePayment || !decision.createPortfolio) {
    return freshEscrow.status === "held" ? "held" as const : "unconfirmed" as const;
  }
  await persistRelease({ ...fresh, escrow: freshEscrow });
  await notifyProjectReleased(fresh.id, fresh.acceptedSeekerId, fresh.employerId, fresh.title);
  return "released" as const;
}

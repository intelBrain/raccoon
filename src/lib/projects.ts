import { randomBytes } from "node:crypto";
import { Prisma } from "@prisma/client";
import { audit } from "./auth";
import { awardDecision } from "./award";
import { randomToken } from "./crypto";
import { prisma } from "./db";
import { getDirectConnectBaseFee } from "./direct-connect-fee";
import { notify } from "./notify";
import { slugify } from "./jobs";
import { parseJson } from "./json";
import { initializePaystack, paystackAmount, paystackCheckoutUrl, verifyPaystackTransaction } from "./payments/paystack";
import { quoteConnection } from "./pricing";
import {
  asEscrowStatus,
  asProjectStatus,
  completionReason,
  DEFAULT_MILESTONE_TITLES,
  holdProjectFunds,
  parseMilestoneStatus,
  parseMilestoneTitle,
  parseReviewComment,
  parseReviewScore,
  paystackIsConfigured,
  portfolioOutcome,
  portfolioSummary,
  settleProject,
  type ParsedProjectInput,
  type ProjectStatus,
  type ProviderConfirmation,
} from "./project-loop";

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
      created = await prisma.project.create({
        data: {
          employerId: actor.id,
          title: input.title,
          slug: slugify(input.title),
          deliverables: input.deliverables,
          skills: JSON.stringify(input.skills),
          timeline: input.timeline,
          budgetMinor: input.budgetMinor,
          currency: input.currency,
          deadlineAt: input.deadlineAt,
          status: "open",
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

export async function applyToProject(actor: Actor, slug: string) {
  if (actor.role !== "seeker") throw new ProjectError("Only talent can apply to a project.", 403);
  const project = await prisma.project.findUnique({
    where: { slug },
    select: { id: true, status: true, title: true, employerId: true },
  });
  if (!project) throw new ProjectError("Project not found.", 404);
  if (project.status !== "open") throw new ProjectError("This project is not open for applications.", 409);
  const existing = await prisma.projectApplication.findUnique({
    where: { projectId_seekerId: { projectId: project.id, seekerId: actor.id } },
  });
  if (existing?.status === "invited") {
    await prisma.projectApplication.update({ where: { id: existing.id }, data: { status: "applied" } });
    await audit("project.invite.accept", "Project", project.id, actor.id);
    await safeNotify(project.employerId, "Invitation accepted", `${actor.name} accepted the invitation for ${project.title}.`);
    return project;
  }
  if (existing) throw new ProjectError("You already applied to this project.", 409);
  try {
    await prisma.projectApplication.create({ data: { projectId: project.id, seekerId: actor.id, status: "applied" } });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new ProjectError("You already applied to this project.", 409);
    }
    throw error;
  }
  await audit("project.apply", "Project", project.id, actor.id);
  await safeNotify(project.employerId, "New project application", `${actor.name} applied to ${project.title}.`);
  return project;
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

export async function acceptProjectInvite(actor: Actor, slug: string) {
  if (actor.role !== "seeker") throw new ProjectError("Only the invited talent can accept this invitation.", 403);
  const project = await prisma.project.findUnique({ where: { slug }, select: { id: true, status: true, title: true, employerId: true } });
  if (!project) throw new ProjectError("Project not found.", 404);
  if (project.status !== "open") throw new ProjectError("This invitation is no longer open.", 409);
  const application = await prisma.projectApplication.findUnique({
    where: { projectId_seekerId: { projectId: project.id, seekerId: actor.id } },
  });
  if (!application || application.status !== "invited") throw new ProjectError("There is no invitation to accept.", 404);
  await prisma.projectApplication.update({ where: { id: application.id }, data: { status: "applied" } });
  await audit("project.invite.accept", "Project", project.id, actor.id);
  await safeNotify(project.employerId, "Invitation accepted", `${actor.name} accepted the invitation for ${project.title}. You can accept them, then pay, before the workspace opens.`);
  return project;
}

export async function beginProjectPayment(actor: Actor, slug: string): Promise<PaymentStart> {
  const project = await prisma.project.findUnique({ where: { slug }, include: { escrow: true } });
  if (!project) throw new ProjectError("Project not found.", 404);
  if (actor.role !== "employer" || project.employerId !== actor.id) {
    throw new ProjectError("Only the business that posted this project can pay.", 403);
  }
  if (!project.escrow || !project.acceptedSeekerId) throw new ProjectError("Accept a talent before paying.", 409);
  if (project.status === "cancelled") throw new ProjectError("This project was cancelled. Pay was not released.", 409);
  if (project.status === "completed" || project.escrow.status === "released") {
    throw new ProjectError("This payment is already released.", 409);
  }
  if (project.escrow.status === "held") return { configured: true, authorizationUrl: null };
  const secret = process.env.PAYSTACK_SECRET_KEY;
  if (!paystackIsConfigured(secret)) return { configured: false, authorizationUrl: null };
  const charge = paystackAmount(project.budgetMinor, project.currency);
  if (!charge) {
    throw new ProjectError("This budget cannot be collected by Paystack. Check the amount and the 3-letter currency.", 400);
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
    if (message === "Paystack is not configured.") throw new ProjectError("Payment is not configured.", 503);
    throw new ProjectError("Paystack could not start the payment.", 502);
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

export async function acceptProjectApplicant(actor: Actor, slug: string, seekerId: string) {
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
    await transaction.projectEscrow.create({
      data: {
        projectId: project.id,
        employerId: actor.id,
        provider: "paystack",
        status: "awaiting_payment",
        amountMinor: project.budgetMinor,
        currency: project.currency,
        providerRef: `prj_${randomBytes(16).toString("hex")}`,
        idempotencyKey: `project-escrow-${project.id}`,
      },
    });
  });
  await audit("project.accept", "Project", project.id, actor.id, { seekerId });
  await safeNotify(seekerId, "Project accepted", `${actor.name} accepted you for ${project.title}. The workspace is open.`);
  try {
    const payment = await beginProjectPayment(actor, project.slug);
    return { slug: project.slug, payment };
  } catch (error) {
    const message = error instanceof ProjectError ? error.message : "Paystack could not start the payment.";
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
      throw new ProjectError("Payment could not be released because the Paystack confirmation did not match the held charge.", 409);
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
    await transaction.portfolioItem.upsert({
      where: { projectId: project.id },
      create: { ...card, projectId: project.id },
      update: card,
    });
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
      return { released: true, reason: "This project is already completed and payment is released." };
    }
    if (error instanceof ProjectError) throw error;
    throw new ProjectError("Payment could not be released.", 409);
  }
  if (project.acceptedSeekerId) {
    await safeNotify(project.acceptedSeekerId, "Project payment released", `${project.title} is complete and the held payment is released.`);
    await safeNotify(project.employerId, "Project payment released", `${project.title} is complete and the held payment is released.`);
  }
  return { released: true, reason: decision.reason };
}

export async function syncProjectHold(projectId: string) {
  const project = await prisma.project.findUnique({ where: { id: projectId }, include: { escrow: true } });
  if (!project?.escrow || project.escrow.status === "released" || project.status === "completed") return;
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
  if (project.acceptedSeekerId) {
    await safeNotify(project.acceptedSeekerId, "Project cancelled", `${project.title} was cancelled. Pay was not released.`);
  }
}

async function partyProject(actor: Actor, slug: string) {
  const project = await prisma.project.findUnique({ where: { slug } });
  if (!project) throw new ProjectError("Project not found.", 404);
  if (project.employerId !== actor.id && project.acceptedSeekerId !== actor.id) {
    throw new ProjectError("You are not part of this project.", 403);
  }
  return project;
}

export async function addProjectMessage(actor: Actor, slug: string, body: string) {
  const project = await partyProject(actor, slug);
  if (project.status === "cancelled") throw new ProjectError("This project was cancelled.", 409);
  if (project.status === "completed") throw new ProjectError("This project is complete. The workspace is closed for new messages.", 409);
  if (project.status !== "accepted" && project.status !== "in_progress") {
    throw new ProjectError("The workspace opens after a talent is accepted.", 409);
  }
  const message = await prisma.projectMessage.create({ data: { projectId: project.id, authorId: actor.id, body } });
  const otherId = actor.id === project.employerId ? project.acceptedSeekerId : project.employerId;
  if (otherId) await safeNotify(otherId, "New project message", `${actor.name} sent a message on ${project.title}.`);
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
    include: { project: { select: { employerId: true, acceptedSeekerId: true } } },
  });
  if (!file || (file.project.employerId !== userId && file.project.acceptedSeekerId !== userId)) {
    throw new ProjectError("File not found.", 404);
  }
  return file;
}

export async function ensureProjectMilestones(projectId: string) {
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: { employerId: true, status: true },
  });
  if (!project || (project.status !== "in_progress" && project.status !== "completed")) return;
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
  const application = await prisma.projectApplication.findUnique({
    where: { projectId_seekerId: { projectId: project.id, seekerId: actor.id } },
    select: { id: true },
  });
  if (!application && project.acceptedSeekerId !== actor.id) {
    throw new ProjectError("Apply to this project before paying Direct Connect.", 409);
  }
  const paid = await prisma.connection.findFirst({
    where: {
      seekerId: actor.id,
      projectId: project.id,
      paidAt: { not: null },
      status: { in: ["active", "hired"] },
    },
    select: { id: true },
  });
  if (paid) return { configured: true, authorizationUrl: null };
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
  const [baseFeeMinor, seeker] = await Promise.all([
    getDirectConnectBaseFee(),
    prisma.user.findUnique({ where: { id: actor.id }, select: { currency: true, email: true } }),
  ]);
  const quote = quoteConnection({
    seniority: "mid",
    location: "remote",
    demand: "medium",
    userTier: "free",
    currency: seeker?.currency || "USD",
    baseFeeMinor,
  });
  const charge = paystackAmount(quote.totalMinor, quote.currency);
  if (!charge) throw new ProjectError("This Direct Connect fee cannot be collected by Paystack.", 400);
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
    if (message === "Paystack is not configured.") return { configured: false, authorizationUrl: null };
    throw new ProjectError("Paystack could not start Direct Connect.", 502);
  }
}

export async function applyProjectPaystackEvent(event: ProviderConfirmation) {
  const escrowDelegate = (prisma as { projectEscrow?: { findFirst?: unknown } }).projectEscrow;
  if (typeof escrowDelegate?.findFirst !== "function") return "ignored" as const;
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
  if (fresh.acceptedSeekerId) {
    await safeNotify(fresh.acceptedSeekerId, "Project payment released", `${fresh.title} is complete and the held payment is released.`);
    await safeNotify(fresh.employerId, "Project payment released", `${fresh.title} is complete and the held payment is released.`);
  }
  return "released" as const;
}

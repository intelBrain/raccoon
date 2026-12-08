import { NextRequest, NextResponse } from "next/server";
import { requireDepartmentPermission } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { slugify } from "@/lib/jobs";
import { isDepartmentId } from "@/lib/department-types";
import { hasSameOrigin, redirectToPath } from "@/lib/request-origin";
import { refreshSeekerVerification } from "@/lib/verification";
import { parseJobInput } from "@/lib/job-input";
import { parsePayRange, parseProjectInput } from "@/lib/project-loop";
import { notifyMatchingAlerts } from "@/lib/job-alerts";

type ActionInput = Record<string, unknown>;

async function readInput(request: NextRequest): Promise<ActionInput | null> {
  if (request.headers.get("content-type")?.includes("application/json")) {
    try {
      const body: unknown = await request.json();
      return body && typeof body === "object" && !Array.isArray(body) ? body as ActionInput : null;
    } catch {
      return null;
    }
  }
  try {
    const form = await request.formData();
    return Object.fromEntries(form.entries());
  } catch {
    return null;
  }
}

function text(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function actionResponse(request: NextRequest, department: string, payload: { created?: boolean; error?: string }, status = 200) {
  if (request.headers.get("content-type")?.includes("application/json")) {
    return NextResponse.json(payload, { status });
  }
  const query = new URLSearchParams(payload.error ? { error: payload.error } : { updated: "1" });
  return redirectToPath(`/admin/departments/${department}?${query}`);
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ department: string }> },
) {
  if (!hasSameOrigin(request)) return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403 });
  const { department } = await params;
  if (!isDepartmentId(department)) return NextResponse.json({ error: "Department not found." }, { status: 404 });
  const input = await readInput(request);
  if (!input) return actionResponse(request, department, { error: "Invalid request body." }, 400);
  const action = text(input.action);

  try {
    if (department === "human-resources" && action === "user-status") {
      const actor = await requireDepartmentPermission("hr:people", department);
      const userId = text(input.userId);
      const status = text(input.status);
      if (!userId || !["active", "suspended"].includes(status)) {
        return actionResponse(request, department, { error: "A user and valid account status are required." }, 400);
      }
      const account = await prisma.user.findFirst({
        where: { id: userId, deletedAt: null, role: { in: ["seeker", "employer"] } },
        select: { id: true },
      });
      if (!account) return actionResponse(request, department, { error: "User account not found." }, 404);
      await prisma.$transaction(async (transaction) => {
        await transaction.user.update({ where: { id: userId }, data: { status } });
        if (status !== "active") {
          await transaction.session.deleteMany({ where: { userId } });
        }
        await transaction.auditLog.create({
          data: {
            action: "hr.user.status",
            entity: "User",
            entityId: userId,
            userId: actor.id,
            metadata: JSON.stringify({ status }),
          },
        });
      });
      return actionResponse(request, department, { created: true });
    }

    if (department === "human-resources" && action === "seeker-kyc") {
      const actor = await requireDepartmentPermission("hr:people", department);
      const userId = text(input.userId);
      const status = text(input.status);
      if (!userId || !["verified", "rejected"].includes(status)) {
        return actionResponse(request, department, { error: "A seeker and valid identity-review decision are required." }, 400);
      }
      const seeker = await prisma.user.findFirst({
        where: { id: userId, role: "seeker", kycStatus: "pending", deletedAt: null },
        select: { id: true },
      });
      if (!seeker) return actionResponse(request, department, { error: "Pending seeker review not found." }, 404);
      await prisma.$transaction(async (transaction) => {
        await transaction.user.update({ where: { id: seeker.id }, data: { kycStatus: status } });
        await transaction.auditLog.create({
          data: {
            action: `hr.seeker.kyc.${status}`,
            entity: "User",
            entityId: seeker.id,
            userId: actor.id,
            metadata: JSON.stringify({ status }),
          },
        });
      });
      await refreshSeekerVerification(seeker.id);
      return actionResponse(request, department, { created: true });
    }

    if (department === "human-resources" && action === "kyc-status") {
      const actor = await requireDepartmentPermission("hr:documents", department);
      const documentId = text(input.documentId);
      const status = text(input.status);
      if (!documentId || !["approved", "rejected"].includes(status)) {
        return actionResponse(request, department, { error: "A document and valid review decision are required." }, 400);
      }
      await prisma.$transaction(async (transaction) => {
        const document = await transaction.kycDocument.findUnique({
          where: { id: documentId },
          select: { id: true, employerId: true, ownerUserId: true, employer: { select: { userId: true } } },
        });
        if (!document) throw new Error("KYC_DOCUMENT_NOT_FOUND");
        const ownerUserId = document.ownerUserId ?? document.employer?.userId;
        if (!ownerUserId) throw new Error("KYC_DOCUMENT_OWNER_NOT_FOUND");
        await transaction.kycDocument.update({ where: { id: document.id }, data: { status } });
        const documents = await transaction.kycDocument.findMany({
          where: document.employerId
            ? { employerId: document.employerId }
            : { ownerUserId, employerId: null },
          select: { status: true },
        });
        const accountStatus = documents.some((item) => item.status === "rejected")
          ? "rejected"
          : documents.length > 0 && documents.every((item) => item.status === "approved")
            ? "verified"
            : "pending";
        await transaction.user.update({ where: { id: ownerUserId }, data: { kycStatus: accountStatus } });
        await transaction.auditLog.create({
          data: {
            action: `hr.kyc.${status}`,
            entity: "KycDocument",
            entityId: document.id,
            userId: actor.id,
            metadata: JSON.stringify({ accountKycStatus: accountStatus }),
          },
        });
      });
      return actionResponse(request, department, { created: true });
    }

    if (department === "human-resources" && action === "create-job") {
      const actor = await requireDepartmentPermission("hr:jobs", department);
      const employerId = text(input.employerId);
      if (!employerId) return actionResponse(request, department, { error: "Choose an employer account." }, 400);
      let jobInput;
      try {
        jobInput = parseJobInput(input, "KES");
      } catch (error) {
        const message = error instanceof Error ? error.message : "Check the job details and try again.";
        return actionResponse(request, department, { error: message }, 400);
      }
      const employer = await prisma.user.findFirst({
        where: { id: employerId, role: "employer", status: "active", deletedAt: null },
        select: { id: true },
      });
      if (!employer) return actionResponse(request, department, { error: "Choose an active employer account." }, 404);
      const jobId = await prisma.$transaction(async (transaction) => {
        const job = await transaction.job.create({
          data: {
            employerId: employer.id,
            title: jobInput.title,
            slug: slugify(jobInput.title),
            descriptionMd: jobInput.descriptionMd,
            skills: JSON.stringify(jobInput.skills),
            benefits: JSON.stringify(jobInput.benefits),
            location: jobInput.location,
            remote: jobInput.remote,
            jobType: jobInput.jobType,
            experienceLevel: jobInput.experienceLevel,
            openToFirstProject: jobInput.openToFirstProject,
            salaryMin: jobInput.salaryMin,
            salaryMax: jobInput.salaryMax,
            currency: jobInput.currency,
            source: jobInput.source,
            sourceUrl: jobInput.sourceUrl,
            responseHours: jobInput.responseHours,
            status: "open",
          },
          select: { id: true },
        });
        await transaction.auditLog.create({
          data: {
            action: "hr.job.created_for_employer",
            entity: "Job",
            entityId: job.id,
            userId: actor.id,
            metadata: JSON.stringify({
              employerId: employer.id,
              postedBy: actor.department || "platform",
              title: jobInput.title,
              salaryMin: jobInput.salaryMin,
              salaryMax: jobInput.salaryMax,
              currency: jobInput.currency,
              jobType: jobInput.jobType,
              remote: jobInput.remote,
              source: jobInput.source,
            }),
          },
        });
        return job.id;
      });
      await notifyMatchingAlerts([jobId]);
      return actionResponse(request, department, { created: true });
    }

    if (department === "human-resources" && action === "create-project") {
      const actor = await requireDepartmentPermission("hr:jobs", department);
      const employerId = text(input.employerId);
      if (!employerId) return actionResponse(request, department, { error: "Choose a business." }, 400);
      let projectInput;
      let range;
      try {
        range = parsePayRange(input.budgetMin, input.budgetMax);
        projectInput = parseProjectInput({ ...input, budget: input.budgetMax });
        if (!projectInput.deadlineAt) throw new Error("Enter a deadline.");
        if (projectInput.deadlineAt.getTime() < Date.now() - 60_000) throw new Error("Choose a deadline that is still ahead.");
      } catch (error) {
        const message = error instanceof Error ? error.message : "Check the project details and try again.";
        return actionResponse(request, department, { error: message }, 400);
      }
      const employer = await prisma.user.findFirst({
        where: { id: employerId, role: "employer", status: "active", deletedAt: null },
        select: { id: true },
      });
      if (!employer) return actionResponse(request, department, { error: "Choose an active business." }, 404);
      await prisma.$transaction(async (transaction) => {
        const project = await transaction.project.create({
          data: {
            employerId: employer.id,
            title: projectInput.title,
            slug: slugify(projectInput.title),
            deliverables: projectInput.deliverables,
            skills: JSON.stringify(projectInput.skills),
            timeline: projectInput.timeline,
            responseHours: projectInput.responseHours,
            budgetMinor: range.maxMinor,
            budgetMinMinor: range.minMinor,
            budgetMaxMinor: range.maxMinor,
            currency: projectInput.currency,
            deadlineAt: projectInput.deadlineAt,
            status: "open",
            teamSize: projectInput.teamSize,
            paymentSplit: projectInput.paymentSplit,
            experienceFit: projectInput.experienceFit,
            showTeamNames: projectInput.showTeamNames,
          },
          select: { id: true },
        });
        await transaction.auditLog.create({
          data: {
            action: "hr.project.created_for_employer",
            entity: "Project",
            entityId: project.id,
            userId: actor.id,
            metadata: JSON.stringify({
              employerId: employer.id,
              postedBy: actor.department || "platform",
              title: projectInput.title,
              budgetMinMinor: range.minMinor,
              budgetMaxMinor: range.maxMinor,
              currency: projectInput.currency,
              deadlineAt: projectInput.deadlineAt?.toISOString() ?? null,
            }),
          },
        });
      });
      return actionResponse(request, department, { created: true });
    }

    if (department === "legal" && action === "legal-record") {
      const actor = await requireDepartmentPermission("legal:records", department);
      const title = text(input.title);
      const category = text(input.category);
      const summary = text(input.summary);
      const status = text(input.status);
      if (
        title.length < 2 || title.length > 200 ||
        summary.length < 10 || summary.length > 10000 ||
        !["compliance", "policy", "contract", "litigation", "other"].includes(category) ||
        !["open", "in_progress", "completed"].includes(status)
      ) {
        return actionResponse(request, department, { error: "Enter a valid title, category, status, and summary." }, 400);
      }
      await prisma.auditLog.create({
        data: {
          action: "legal.record.created",
          entity: "LegalWork",
          userId: actor.id,
          metadata: JSON.stringify({ title, category, status, summary }),
        },
      });
      return actionResponse(request, department, { created: true });
    }

    return actionResponse(request, department, { error: "This action is not available in the selected department." }, 400);
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") {
      return actionResponse(request, department, { error: "Sign in to continue." }, 401);
    }
    if (error instanceof Error && error.message === "Forbidden") {
      return actionResponse(request, department, { error: "You do not have permission for this department action." }, 403);
    }
    if (error instanceof Error && ["KYC_DOCUMENT_NOT_FOUND", "KYC_DOCUMENT_OWNER_NOT_FOUND"].includes(error.message)) {
      return actionResponse(request, department, { error: "KYC document not found." }, 404);
    }
    console.error("Could not complete the department action:", error);
    return actionResponse(request, department, { error: "The department action could not be completed. Please retry." }, 503);
  }
}

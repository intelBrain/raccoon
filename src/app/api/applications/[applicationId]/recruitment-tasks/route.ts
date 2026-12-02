import { NextRequest, NextResponse } from "next/server";
import { isPlatformAdmin, requirePermission } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { hasSameOrigin, redirectToPath } from "@/lib/request-origin";
import { advanceApplicationStage, isRecruitmentTaskKind, stageForRecruitmentTask } from "@/lib/recruitment-policy";
import {
  MAX_RECRUITMENT_FILE_SIZE,
  recruitmentFileType,
  removeRecruitmentFile,
  saveRecruitmentFile,
} from "@/lib/recruitment-files";
import { notify } from "@/lib/notify";

export const runtime = "nodejs";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ applicationId: string }> },
) {
  if (!hasSameOrigin(request)) return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403 });
  let actor: Awaited<ReturnType<typeof requirePermission>>;
  try {
    actor = await requirePermission("applications:manage");
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not authorize this request.";
    return NextResponse.json({ error: message }, { status: message === "Unauthorized" ? 401 : 403 });
  }
  const { applicationId } = await params;
  const application = await prisma.application.findUnique({
    where: { id: applicationId },
    include: { job: { select: { id: true, title: true, employerId: true } } },
  });
  if (!application) return NextResponse.json({ error: "Application not found." }, { status: 404 });
  if (!isPlatformAdmin(actor) && (actor.role !== "employer" || actor.id !== application.job.employerId)) {
    return NextResponse.json({ error: "You can only manage recruitment for your own job posts." }, { status: 403 });
  }

  let savedPath: string | undefined;
  let taskCreated = false;
  try {
    const form = await request.formData();
    const kind = form.get("kind");
    const title = String(form.get("title") ?? "").trim();
    const instructions = String(form.get("instructions") ?? "").trim();
    const dueAtValue = String(form.get("dueAt") ?? "").trim();
    const dueAt = dueAtValue ? new Date(dueAtValue) : null;
    const file = form.get("file");
    if (
      !isRecruitmentTaskKind(kind) ||
      title.length < 3 || title.length > 150 ||
      instructions.length < 20 || instructions.length > 10000 ||
      (dueAt && Number.isNaN(dueAt.getTime())) ||
      application.stage === "hired" || application.stage === "rejected"
    ) {
      return redirectToPath(`/employer?recruitmentError=${encodeURIComponent("Check the task type, title, instructions, and application status.")}`);
    }

    let filename: string | null = null;
    let mimeType: string | null = null;
    if (file instanceof File && file.size > 0) {
      if (file.size > MAX_RECRUITMENT_FILE_SIZE) throw new Error("Recruitment files must be 5 MB or smaller.");
      const fileType = recruitmentFileType(file.name);
      if (!fileType) throw new Error("Upload the interview or task as a PDF or DOCX file.");
      if (file.type && file.type !== fileType.mimeType && file.type !== "application/octet-stream") {
        throw new Error("The selected file type does not match its extension.");
      }
      const buffer = Buffer.from(await file.arrayBuffer());
      const signatureMatches = fileType.extension === ".pdf"
        ? buffer.subarray(0, 5).toString("ascii") === "%PDF-"
        : buffer.subarray(0, 2).toString("ascii") === "PK";
      if (!signatureMatches) throw new Error("The uploaded file is not a valid PDF or DOCX document.");
      savedPath = await saveRecruitmentFile(buffer, fileType.extension, fileType.mimeType);
      filename = file.name.replace(/[\r\n]/g, "_").slice(0, 240);
      mimeType = fileType.mimeType;
    } else if (kind === "interview" || kind === "assessment") {
      throw new Error("Attach the interview or assessment file before assigning this task.");
    }

    const task = await prisma.$transaction(async (transaction) => {
      const created = await transaction.recruitmentTask.create({
        data: {
          applicationId: application.id,
          kind,
          title,
          instructions,
          filePath: savedPath,
          filename,
          mimeType,
          dueAt,
        },
      });
      await transaction.application.update({
        where: { id: application.id },
        data: { stage: advanceApplicationStage(application.stage, stageForRecruitmentTask(kind)) },
      });
      await transaction.auditLog.create({
        data: {
          action: "recruitment.task.assigned",
          entity: "RecruitmentTask",
          entityId: created.id,
          userId: actor.id,
          metadata: JSON.stringify({ applicationId: application.id, kind, title }),
        },
      });
      return created;
    });
    taskCreated = true;
    try {
      await notify(application.seekerId, "A recruitment step is ready", `${title} is ready for ${application.job.title}.`, "email");
    } catch (error) {
      console.error("Recruitment step was assigned, but seeker notification failed:", error);
    }
    return redirectToPath(`/employer?task=assigned&taskId=${encodeURIComponent(task.id)}`);
  } catch (error) {
    if (savedPath && !taskCreated) {
      try {
        await removeRecruitmentFile(savedPath);
      } catch (cleanupError) {
        console.error("Could not remove an unclaimed recruitment file:", cleanupError);
      }
    }
    const message = error instanceof Error ? error.message : "Could not assign the recruitment step.";
    if (message === "Unauthorized") return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });
    if (message === "Forbidden") return NextResponse.json({ error: "You cannot manage this application." }, { status: 403 });
    if (message.startsWith("The uploaded") || message.startsWith("Upload") || message.startsWith("Recruitment") || message.startsWith("Attach") || message.startsWith("The selected")) {
      return redirectToPath(`/employer?recruitmentError=${encodeURIComponent(message)}`);
    }
    console.error("Could not assign a recruitment task:", error);
    return redirectToPath(`/employer?recruitmentError=${encodeURIComponent("Could not assign the recruitment step. Please retry.")}`);
  }
}

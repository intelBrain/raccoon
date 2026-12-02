import { NextRequest, NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { hasSameOrigin, redirectToPath } from "@/lib/request-origin";
import {
  MAX_RECRUITMENT_FILE_SIZE,
  recruitmentFileType,
  removeRecruitmentFile,
  saveRecruitmentFile,
} from "@/lib/recruitment-files";
import { advanceApplicationStage } from "@/lib/recruitment-policy";
import { notify } from "@/lib/notify";

export const runtime = "nodejs";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ taskId: string }> },
) {
  if (!hasSameOrigin(request)) return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403 });
  const user = await currentUser();
  if (!user) return redirectToPath("/login");
  if (user.role !== "seeker") return new NextResponse("Not found", { status: 404 });
  const { taskId } = await params;
  const task = await prisma.recruitmentTask.findUnique({
    where: { id: taskId },
    include: { application: { include: { job: { select: { title: true, employerId: true } } } } },
  });
  if (!task || task.application.seekerId !== user.id) return new NextResponse("Not found", { status: 404 });
  if (!["assigned", "revision_requested"].includes(task.status)) {
    return redirectToPath("/seeker?taskError=This%20recruitment%20step%20is%20not%20accepting%20a%20response.");
  }

  let savedPath: string | undefined;
  let responseSaved = false;
  try {
    const form = await request.formData();
    const responseText = String(form.get("responseText") ?? "").trim();
    let responseFilename: string | null = null;
    let responseMimeType: string | null = null;
    const responseFile = form.get("responseFile");

    if (task.kind === "interview" || task.kind === "assessment") {
      if (responseText.length < 20 || responseText.length > 10000) {
        throw new Error("Write a response of at least 20 characters and no more than 10,000.");
      }
    } else if (task.kind === "document") {
      if (!(responseFile instanceof File) || responseFile.size === 0) throw new Error("Choose the requested document to upload.");
      if (responseFile.size > MAX_RECRUITMENT_FILE_SIZE) throw new Error("Recruitment documents must be 5 MB or smaller.");
      const fileType = recruitmentFileType(responseFile.name);
      if (!fileType) throw new Error("Upload a PDF or DOCX document.");
      if (responseFile.type && responseFile.type !== fileType.mimeType && responseFile.type !== "application/octet-stream") {
        throw new Error("The selected file type does not match its extension.");
      }
      const buffer = Buffer.from(await responseFile.arrayBuffer());
      const signatureMatches = fileType.extension === ".pdf"
        ? buffer.subarray(0, 5).toString("ascii") === "%PDF-"
        : buffer.subarray(0, 2).toString("ascii") === "PK";
      if (!signatureMatches) throw new Error("The uploaded file is not a valid PDF or DOCX document.");
      savedPath = await saveRecruitmentFile(buffer, fileType.extension, fileType.mimeType);
      responseFilename = responseFile.name.replace(/[\r\n]/g, "_").slice(0, 240);
      responseMimeType = fileType.mimeType;
    } else if ((task.kind === "contract" || task.kind === "code_of_conduct") && form.get("signed") !== "yes") {
      throw new Error("Confirm that you have read and agree before signing.");
    }

    const status = task.kind === "contract" || task.kind === "code_of_conduct" ? "signed" : "submitted";
    await prisma.$transaction(async (transaction) => {
      await transaction.recruitmentTask.update({
        where: { id: task.id },
        data: {
          responseText: responseText || null,
          responsePath: savedPath,
          responseFilename,
          responseMimeType,
          status,
          signedAt: status === "signed" ? new Date() : null,
          signedName: status === "signed" ? user.name : null,
        },
      });
      const nextStage = task.kind === "interview"
        ? "interviewed"
        : task.kind === "assessment"
          ? "performance_review"
          : task.kind === "document"
            ? "documents"
            : task.kind === "contract"
              ? "contract"
              : "onboarding";
      await transaction.application.update({
        where: { id: task.applicationId },
        data: { stage: advanceApplicationStage(task.application.stage, nextStage) },
      });
      await transaction.auditLog.create({
        data: {
          action: status === "signed" ? "recruitment.task.signed" : "recruitment.task.submitted",
          entity: "RecruitmentTask",
          entityId: task.id,
          userId: user.id,
          metadata: JSON.stringify({ applicationId: task.applicationId, kind: task.kind }),
        },
      });
    });
    responseSaved = true;
    if (savedPath && task.responsePath && savedPath !== task.responsePath) {
      try {
        await removeRecruitmentFile(task.responsePath);
      } catch (error) {
        console.error("Could not remove a replaced recruitment response file:", error);
      }
    }
    try {
      await notify(
        task.application.job.employerId,
        "Candidate completed a recruitment step",
        `${user.name} submitted ${task.title} for ${task.application.job.title}.`,
        "email",
      );
    } catch (error) {
      console.error("Candidate response was saved, but employer notification failed:", error);
    }
    return redirectToPath("/seeker?task=updated");
  } catch (error) {
    if (savedPath && !responseSaved) {
      try {
        await removeRecruitmentFile(savedPath);
      } catch (cleanupError) {
        console.error("Could not remove an unclaimed recruitment response file:", cleanupError);
      }
    }
    const message = error instanceof Error ? error.message : "Could not submit the recruitment step.";
    if (message.startsWith("Write") || message.startsWith("Choose") || message.startsWith("Recruitment") || message.startsWith("Upload") || message.startsWith("The selected") || message.startsWith("The uploaded") || message.startsWith("Confirm")) {
      return redirectToPath(`/seeker?taskError=${encodeURIComponent(message)}`);
    }
    console.error("Could not submit a recruitment task:", error);
    return redirectToPath("/seeker?taskError=Could%20not%20submit%20the%20recruitment%20step.%20Please%20retry.");
  }
}

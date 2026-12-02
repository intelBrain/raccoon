import { NextRequest, NextResponse } from "next/server";
import { currentUser, isPlatformAdmin } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { readRecruitmentFile } from "@/lib/recruitment-files";

export const runtime = "nodejs";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ taskId: string }> },
) {
  const user = await currentUser();
  if (!user) return new NextResponse("Not found", { status: 404 });
  const { taskId } = await params;
  const task = await prisma.recruitmentTask.findUnique({
    where: { id: taskId },
    include: { application: { include: { job: { select: { employerId: true } } } } },
  });
  if (!task) return new NextResponse("Not found", { status: 404 });
  const isSeeker = user.role === "seeker" && task.application.seekerId === user.id;
  const isEmployer = user.role === "employer" && task.application.job.employerId === user.id;
  if (!isSeeker && !isEmployer && !isPlatformAdmin(user)) return new NextResponse("Not found", { status: 404 });

  const purpose = request.nextUrl.searchParams.get("purpose");
  const isResponse = purpose === "response";
  const storagePath = isResponse ? task.responsePath : task.filePath;
  const filename = isResponse ? task.responseFilename : task.filename;
  const mimeType = isResponse ? task.responseMimeType : task.mimeType;
  if (!storagePath || !filename || !mimeType) return new NextResponse("File not found", { status: 404 });
  const buffer = await readRecruitmentFile(storagePath);
  if (!buffer) return new NextResponse("File not found", { status: 404 });
  const safeFallback = filename.replace(/[^\x20-\x7e]|["\\]/g, "_");
  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      "Content-Type": mimeType,
      "Content-Disposition": `attachment; filename="${safeFallback}"; filename*=UTF-8''${encodeURIComponent(filename)}`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

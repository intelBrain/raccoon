import { NextRequest, NextResponse } from "next/server";
import { currentUser, isPlatformAdmin } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { readResume } from "@/lib/resume";

export const runtime = "nodejs";

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user || (user.role !== "employer" && !isPlatformAdmin(user))) {
    return new NextResponse("Not found", { status: 404 });
  }
  const { id } = await params;
  const application = await prisma.application.findUnique({
    where: { id },
    select: {
      job: { select: { employerId: true } },
      seeker: { select: { seeker: { select: { resumePath: true, resumeFilename: true, resumeMimeType: true } } } },
    },
  });
  const resume = application?.seeker.seeker;
  if (
    !application ||
    (!isPlatformAdmin(user) && application.job.employerId !== user.id) ||
    !resume?.resumePath
  ) {
    return new NextResponse("Not found", { status: 404 });
  }

  const buffer = await readResume(resume.resumePath);
  if (!buffer) return new NextResponse("CV file not found", { status: 404 });
  const filename = resume.resumeFilename ?? "resume";
  const safeFallback = filename.replace(/[^\x20-\x7e]|["\\]/g, "_");
  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      "Content-Type": resume.resumeMimeType ?? "application/octet-stream",
      "Content-Disposition": `attachment; filename="${safeFallback}"; filename*=UTF-8''${encodeURIComponent(filename)}`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

import { NextRequest, NextResponse } from "next/server";
import { requireDepartmentPermission } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { readResume } from "@/lib/resume";

export const runtime = "nodejs";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ userId: string }> },
) {
  try {
    const actor = await requireDepartmentPermission("hr:documents", "human-resources");
    const { userId } = await params;
    const profile = await prisma.seekerProfile.findFirst({
      where: { userId, user: { role: "seeker", deletedAt: null } },
      select: { resumePath: true, resumeFilename: true, resumeMimeType: true },
    });
    if (!profile?.resumePath) return new NextResponse("Not found", { status: 404 });
    const buffer = await readResume(profile.resumePath);
    if (!buffer) return new NextResponse("CV file not found", { status: 404 });
    await prisma.auditLog.create({
      data: {
        action: "hr.cv.downloaded",
        entity: "SeekerProfile",
        entityId: userId,
        userId: actor.id,
      },
    });
    const filename = profile.resumeFilename ?? "resume";
    const safeFallback = filename.replace(/[^\x20-\x7e]|["\\]/g, "_");
    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type": profile.resumeMimeType ?? "application/octet-stream",
        "Content-Disposition": `attachment; filename="${safeFallback}"; filename*=UTF-8''${encodeURIComponent(filename)}`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") return new NextResponse("Unauthorized", { status: 401 });
    if (error instanceof Error && error.message === "Forbidden") return new NextResponse("Not found", { status: 404 });
    console.error("Could not provide the HR CV download:", error);
    return new NextResponse("The CV could not be downloaded.", { status: 503 });
  }
}

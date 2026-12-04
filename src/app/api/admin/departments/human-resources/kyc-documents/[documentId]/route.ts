import { NextRequest, NextResponse } from "next/server";
import { requireDepartmentPermission } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { readKycFile } from "@/lib/kyc-files";

export const runtime = "nodejs";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ documentId: string }> },
) {
  try {
    const actor = await requireDepartmentPermission("hr:documents", "human-resources");
    const { documentId } = await params;
    const document = await prisma.kycDocument.findUnique({
      where: { id: documentId },
      select: { id: true, filename: true, mimeType: true, storagePath: true },
    });
    if (!document?.storagePath) return new NextResponse("Not found", { status: 404 });
    const buffer = await readKycFile(document.storagePath);
    if (!buffer) return new NextResponse("Document file not found", { status: 404 });
    await prisma.auditLog.create({
      data: {
        action: "hr.kyc_document.downloaded",
        entity: "KycDocument",
        entityId: document.id,
        userId: actor.id,
      },
    });
    const safeFilename = document.filename.replace(/[^\x20-\x7e]|["\\]/g, "_");
    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type": document.mimeType ?? "application/octet-stream",
        "Content-Disposition": `attachment; filename="${safeFilename}"; filename*=UTF-8''${encodeURIComponent(document.filename)}`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") return new NextResponse("Unauthorized", { status: 401 });
    if (error instanceof Error && error.message === "Forbidden") return new NextResponse("Not found", { status: 404 });
    console.error("Could not provide the HR KYC document:", error);
    return new NextResponse("The KYC document could not be downloaded.", { status: 503 });
  }
}

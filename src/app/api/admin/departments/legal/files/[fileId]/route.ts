import { NextRequest, NextResponse } from "next/server";
import { audit, requireDepartmentPermission } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { readProjectFile } from "@/lib/project-files";

export const runtime = "nodejs";

export async function GET(_request: NextRequest, { params }: { params: Promise<{ fileId: string }> }) {
  const { fileId } = await params;
  try {
    const actor = await requireDepartmentPermission("legal:enforce", "legal");
    const file = await prisma.projectFile.findUnique({
      where: { id: fileId },
      select: { id: true, filename: true, mimeType: true, storagePath: true, projectId: true },
    });
    if (!file) return NextResponse.json({ error: "File not found." }, { status: 404 });
    const buffer = await readProjectFile(file.storagePath);
    if (!buffer) return NextResponse.json({ error: "File not found." }, { status: 404 });
    await audit("legal.file.download", "ProjectFile", file.id, actor.id, { projectId: file.projectId, filename: file.filename });
    const safeName = file.filename.replace(/[^\x20-\x7e]|["\\]/g, "_");
    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type": file.mimeType,
        "Content-Disposition": `attachment; filename="${safeName}"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }
}

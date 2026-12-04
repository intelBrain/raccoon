import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { readProjectFile } from "@/lib/project-files";
import { ProjectError, projectFileForParty } from "@/lib/projects";

export const runtime = "nodejs";

export async function GET(_request: NextRequest, { params }: { params: Promise<{ slug: string; fileId: string }> }) {
  const { slug, fileId } = await params;
  try {
    const user = await requireUser();
    const file = await projectFileForParty(slug, fileId, user.id);
    const buffer = await readProjectFile(file.storagePath);
    if (!buffer) return NextResponse.json({ error: "File not found." }, { status: 404, headers: { "Cache-Control": "no-store" } });
    const safeName = file.filename.replace(/[^\x20-\x7e]|["\\]/g, "_");
    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type": file.mimeType,
        "Content-Disposition": `attachment; filename="${safeName}"; filename*=UTF-8''${encodeURIComponent(file.filename)}`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ error: "Sign in to continue." }, { status: 401, headers: { "Cache-Control": "no-store" } });
    }
    if (error instanceof ProjectError) {
      return NextResponse.json({ error: error.message }, { status: error.status, headers: { "Cache-Control": "no-store" } });
    }
    console.error("Project file download failed", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "File not found." }, { status: 404, headers: { "Cache-Control": "no-store" } });
  }
}

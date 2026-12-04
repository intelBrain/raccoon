import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { inspectProjectFile, removeProjectFile, saveProjectFile } from "@/lib/project-files";
import { projectErrorResponse } from "@/lib/project-http";
import { addProjectFileRecord } from "@/lib/projects";
import { hasSameOrigin, redirectToPath } from "@/lib/request-origin";

export const runtime = "nodejs";

export async function POST(request: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  if (!hasSameOrigin(request)) return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403 });
  const { slug } = await params;
  let storagePath: string | undefined;
  try {
    const user = await requireUser();
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) throw new Error("Choose a PDF, PNG, JPG, or DOCX file.");
    const buffer = Buffer.from(await file.arrayBuffer());
    const type = inspectProjectFile(file.name, file.type, file.size, buffer);
    storagePath = await saveProjectFile(buffer, type);
    await addProjectFileRecord(user, slug, {
      filename: path.basename(file.name).slice(0, 180),
      storagePath,
      mimeType: type.mimeType,
      sizeBytes: buffer.length,
    });
    return redirectToPath(`/projects/${slug}/workspace?uploaded=1`);
  } catch (error) {
    if (storagePath) await removeProjectFile(storagePath).catch(() => undefined);
    return projectErrorResponse(request, error, "The file could not be uploaded.", `/projects/${slug}/workspace`);
  }
}

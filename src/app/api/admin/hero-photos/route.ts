import { NextRequest, NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth";
import { inspectHeroPhoto, MAX_HERO_PHOTO_BYTES } from "@/lib/hero-photo-files";
import { addHeroPhoto, readHeroLibrary, removeHeroSlide, restoreHeroBuiltin } from "@/lib/hero-photo-store";
import { hasSameOrigin } from "@/lib/request-origin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

async function authorize() {
  try {
    return await requirePermission("site:hero");
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not authorize this request.";
    return json({ error: message }, message === "Unauthorized" ? 401 : 403);
  }
}

export async function POST(request: NextRequest) {
  if (!hasSameOrigin(request)) return json({ error: "Cross-origin request rejected." }, 403);
  const actor = await authorize();
  if (actor instanceof NextResponse) return actor;
  try {
    const contentType = request.headers.get("content-type") ?? "";
    if (contentType.includes("multipart/form-data")) {
      const form = await request.formData();
      const file = form.get("photo");
      if (!(file instanceof File) || file.size === 0) throw new Error("Choose a photo to add.");
      if (file.size > MAX_HERO_PHOTO_BYTES) throw new Error("Hero photos must be 4 MB or smaller.");
      const buffer = Buffer.from(await file.arrayBuffer());
      const mimeType = inspectHeroPhoto(file.name, file.type, file.size, buffer);
      const library = await addHeroPhoto(buffer, mimeType, actor.id);
      return json(library);
    }
    const body = await request.json() as { action?: unknown; id?: unknown };
    if (body.action === "remove" && typeof body.id === "string") {
      return json(await removeHeroSlide(body.id, actor.id));
    }
    if (body.action === "restore" && typeof body.id === "string") {
      return json(await restoreHeroBuiltin(body.id, actor.id));
    }
    return json({ error: "Choose a photo to add or remove." }, 400);
  } catch (error) {
    const message = error instanceof Error ? error.message : "The photo set could not be updated.";
    return json({ error: message }, 400);
  }
}

export async function GET() {
  const actor = await authorize();
  if (actor instanceof NextResponse) return actor;
  return json(await readHeroLibrary());
}

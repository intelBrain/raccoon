import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const HERO_PHOTO_ID = /^[a-z0-9]{20,32}$/i;

export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!HERO_PHOTO_ID.test(id)) {
    return new NextResponse(null, { status: 404, headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
  }
  const photo = await prisma.heroPhoto.findUnique({
    where: { id },
    select: { kind: true, mimeType: true, bytes: true },
  });
  if (!photo || photo.kind !== "upload" || !photo.bytes || !photo.mimeType) {
    return new NextResponse(null, { status: 404, headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
  }
  return new NextResponse(new Uint8Array(photo.bytes), {
    headers: {
      "Content-Type": photo.mimeType,
      "Content-Disposition": "inline",
      "Cache-Control": "public, max-age=300",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

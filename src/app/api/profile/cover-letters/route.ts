import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { MAX_COVER_LETTERS, parseCoverLetterTemplate, sameLetterName } from "@/lib/cover-letter";
import { prisma } from "@/lib/db";
import { hasSameOrigin, redirectToPath } from "@/lib/request-origin";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  if (!hasSameOrigin(request)) return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403 });
  try {
    const user = await requireUser();
    if (user.role !== "seeker") return redirectToPath("/seeker?saved=letter-talent#seeker-letters");
    const form = await request.formData();
    if (form.get("remove") === "1") {
      const letterId = String(form.get("letterId") || "").trim();
      if (letterId) await prisma.coverLetterTemplate.deleteMany({ where: { id: letterId, userId: user.id } });
      return redirectToPath("/seeker?saved=letter-removed#seeker-letters");
    }
    let draft;
    try {
      draft = parseCoverLetterTemplate({ name: form.get("name"), body: form.get("body") });
    } catch {
      return redirectToPath("/seeker?saved=letter-invalid#seeker-letters");
    }
    const existing = await prisma.coverLetterTemplate.findMany({
      where: { userId: user.id },
      select: { name: true },
    });
    if (existing.some((item) => sameLetterName(item.name, draft.name))) {
      return redirectToPath("/seeker?saved=letter-name#seeker-letters");
    }
    if (existing.length >= MAX_COVER_LETTERS) {
      return redirectToPath("/seeker?saved=letter-limit#seeker-letters");
    }
    await prisma.coverLetterTemplate.create({
      data: { userId: user.id, name: draft.name, body: draft.body },
    });
    return redirectToPath("/seeker?saved=letter#seeker-letters");
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });
    }
    return NextResponse.json({ error: "The letter could not be saved." }, { status: 500 });
  }
}

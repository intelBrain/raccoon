import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { hasSameOrigin, redirectToPath } from "@/lib/request-origin";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  if (!hasSameOrigin(request)) return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403 });
  try {
    const user = await requireUser();
    if (user.role !== "seeker") return redirectToPath("/seeker?error=Only%20talent%20can%20save%20a%20business.");
    const form = await request.formData();
    const employerId = String(form.get("employerId") || "").trim();
    const employer = await prisma.user.findUnique({
      where: { id: employerId },
      select: { id: true, role: true },
    });
    if (!employer || employer.role !== "employer") return redirectToPath("/seeker?error=Business%20not%20found.");
    if (form.get("remove") === "1") {
      await prisma.savedBusiness.deleteMany({ where: { seekerId: user.id, employerId } });
      return redirectToPath("/seeker?saved=removed#seeker-saved-businesses");
    }
    await prisma.savedBusiness.upsert({
      where: { seekerId_employerId: { seekerId: user.id, employerId } },
      create: { seekerId: user.id, employerId },
      update: {},
    });
    const back = String(form.get("back") || "");
    if (back.startsWith("/") && !back.startsWith("//")) return redirectToPath(`${back}${back.includes("?") ? "&" : "?"}saved=1`);
    return redirectToPath("/seeker?saved=1#seeker-saved-businesses");
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });
    }
    return NextResponse.json({ error: "The business could not be saved." }, { status: 500 });
  }
}
